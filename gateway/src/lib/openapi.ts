/**
 * Lee un documento OpenAPI/Swagger y lo convierte en una lista de
 * herramientas candidatas, listas para que el administrador elija cuáles
 * activar (Configuración → un agente → Capacidades → Importar API).
 *
 * Soporta OpenAPI 3.x y Swagger 2.0, ambos en JSON. YAML no está cubierto: la
 * mayoría de frameworks (NestJS, FastAPI, Laravel con l5-swagger…) sirven
 * también una versión JSON del mismo documento, normalmente en la misma URL
 * con `.json` o con `?format=json` al final.
 *
 * Ninguna función de aquí toca la base de datos: solo lee texto y lo
 * convierte en objetos. Guardar lo elegido es cosa de la ruta que llama a
 * `parseOpenApi`.
 */

const METODOS = ["get", "post", "put", "patch", "delete"] as const;
type Metodo = (typeof METODOS)[number];

export type EndpointCandidato = {
  method: Uppercase<Metodo>;
  path: string;
  /** Nombre propuesto para la herramienta (se puede editar antes de guardar). */
  name: string;
  description: string;
  /** JSON Schema de los parámetros, ya combinados (ruta + query + cuerpo). */
  schema: Record<string, unknown>;
};

export type SpecLeida = {
  /**
   * URL base propuesta: el SERVIDOR del que se leyó el documento, más la ruta
   * que este declare. Ver `combinarConElServidorReal` — no es lo mismo que lo
   * que dice el documento.
   */
  baseUrlSugerida: string;
  /**
   * Lo que el documento declara en `servers` (OpenAPI 3) o `host`+`basePath`
   * (Swagger 2). Se devuelve solo para poder avisar en el panel cuando no
   * coincide con la sugerida; no se usa para llamar a nada.
   */
  baseUrlDeclarada: string;
  endpoints: EndpointCandidato[];
  /** Cuántos se descartaron por no poder interpretarlos (sin romper el resto). */
  omitidos: number;
};

/** Evita que un nombre repetido choque con el `@@unique([appId, name])`. */
function nombreUnico(base: string, usados: Set<string>): string {
  let n = base || "endpoint";
  let i = 2;
  while (usados.has(n)) {
    n = `${base}_${i++}`;
  }
  usados.add(n);
  return n;
}

function sanear(s: string): string {
  return s
    .replace(/[{}]/g, "")
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

/**
 * Resuelve `$ref` contra `definiciones` (un mapa nombre → schema). Solo sigue
 * referencias dentro del propio documento (`#/components/schemas/X` o
 * `#/definitions/X`); una referencia externa se deja tal cual en vez de
 * intentar otra petición de red desde aquí.
 *
 * `profundidad` evita colgarse con un `$ref` circular — a partir de 6 niveles
 * se corta y se devuelve lo que haya, que para un JSON Schema de parámetros
 * es más que de sobra.
 */
function resolverRefs(
  nodo: unknown,
  definiciones: Record<string, unknown>,
  profundidad = 0,
): unknown {
  if (profundidad > 6 || nodo === null || typeof nodo !== "object") return nodo;

  if (Array.isArray(nodo)) {
    return nodo.map((n) => resolverRefs(n, definiciones, profundidad + 1));
  }

  const obj = nodo as Record<string, unknown>;
  const ref = obj["$ref"];
  if (typeof ref === "string") {
    const nombre = ref.split("/").pop() ?? "";
    const destino = definiciones[nombre];
    return destino
      ? resolverRefs(destino, definiciones, profundidad + 1)
      : { type: "object" }; // referencia que no se encontró: no se inventa su forma
  }

  const salida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    salida[k] = resolverRefs(v, definiciones, profundidad + 1);
  }
  return salida;
}

type Parametro = {
  name?: string;
  in?: string;
  required?: boolean;
  description?: string;
  schema?: Record<string, unknown>;
  type?: string; // Swagger 2.0 pone el tipo directamente en el parámetro
};

/** Añade los parámetros de ruta/query (y, en Swagger 2, el de tipo `body`). */
function propiedadesDeParametros(
  params: Parametro[],
  definiciones: Record<string, unknown>,
): { properties: Record<string, unknown>; required: string[] } {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const p of params) {
    if (!p.name || p.in === "header" || p.in === "cookie") continue;

    if (p.in === "body") {
      // Swagger 2.0: el cuerpo entero es un parámetro con su propio schema.
      const resuelto = resolverRefs(p.schema ?? { type: "object" }, definiciones) as {
        properties?: Record<string, unknown>;
        required?: string[];
      };
      Object.assign(properties, resuelto.properties ?? {});
      required.push(...(resuelto.required ?? []));
      continue;
    }

    properties[p.name] = {
      type: p.schema?.type ?? p.type ?? "string",
      description: p.description ?? undefined,
    };
    if (p.required) required.push(p.name);
  }

  return { properties, required };
}

/** El cuerpo de OpenAPI 3 (`requestBody`), que Swagger 2 no tiene. */
function propiedadesDeRequestBody(
  requestBody: unknown,
  definiciones: Record<string, unknown>,
): { properties: Record<string, unknown>; required: string[] } {
  const rb = requestBody as
    | { content?: Record<string, { schema?: Record<string, unknown> }> }
    | undefined;
  const schema = rb?.content?.["application/json"]?.schema;
  if (!schema) return { properties: {}, required: [] };

  const resuelto = resolverRefs(schema, definiciones) as {
    type?: string;
    properties?: Record<string, unknown>;
    required?: string[];
  };

  if (resuelto.type && resuelto.type !== "object") {
    // Cuerpo que no es un objeto (un array, un primitivo): se envuelve, para
    // que la herramienta siga teniendo un único objeto de parámetros.
    return { properties: { body: resuelto }, required: [] };
  }

  return {
    properties: resuelto.properties ?? {},
    required: resuelto.required ?? [],
  };
}

/**
 * Une el servidor del que SÍ se pudo leer el documento con la ruta que este
 * declara.
 *
 * El campo `servers` de un OpenAPI es una declaración, y en la práctica viene
 * mal la mitad de las veces: con un `https://api.ejemplo.com` de plantilla que
 * nadie cambió, o con el dominio de producción mientras se prueba en local.
 * Guardar eso como endpoint hace que las herramientas llamen a un sitio que no
 * existe, y el fallo aparece mucho después, cuando el agente ya no encuentra
 * nada y nadie sabe por qué.
 *
 * La URL desde la que se acaba de descargar el documento, en cambio, es un
 * hecho comprobado: respondió. Así que de ahí sale el origen (esquema, host y
 * puerto), y del documento solo se conserva la ruta — que es la parte que sí
 * suele estar bien (`/api`, `/v1`…).
 *
 * Sigue siendo editable a mano antes de guardar, para el caso legítimo de que
 * la documentación viva en un servidor distinto de la API.
 */
function combinarConElServidorReal(rutaDeclarada: string, specUrl: string): string {
  let origen: string;
  try {
    origen = new URL(specUrl).origin;
  } catch {
    return "";
  }
  if (!rutaDeclarada) return origen;

  let ruta: string;
  try {
    // Vale tanto para una relativa ("/api") como para una absoluta
    // ("https://lo-que-sea.com/api"): de ambas se queda solo el camino.
    ruta = new URL(rutaDeclarada, specUrl).pathname;
  } catch {
    ruta = rutaDeclarada.startsWith("/") ? rutaDeclarada : `/${rutaDeclarada}`;
  }

  return `${origen}${ruta}`.replace(/\/+$/, "");
}

function baseUrlDeOpenApi3(
  doc: { servers?: { url?: string }[] },
  specUrl: string,
): { sugerida: string; declarada: string } {
  const servidor = doc.servers?.[0]?.url ?? "";
  let declarada = "";
  if (servidor) {
    try {
      declarada = new URL(servidor, specUrl).toString().replace(/\/+$/, "");
    } catch {
      declarada = servidor;
    }
  }
  return { sugerida: combinarConElServidorReal(servidor, specUrl), declarada };
}

function baseUrlDeSwagger2(
  doc: { host?: string; basePath?: string; schemes?: string[] },
  specUrl: string,
): { sugerida: string; declarada: string } {
  const basePath = doc.basePath ?? "";
  let declarada = "";
  if (doc.host) {
    const esquema =
      doc.schemes?.[0] ??
      (() => {
        try {
          return new URL(specUrl).protocol.replace(":", "");
        } catch {
          return "https";
        }
      })();
    declarada = `${esquema}://${doc.host}${basePath}`.replace(/\/+$/, "");
  }
  return { sugerida: combinarConElServidorReal(basePath, specUrl), declarada };
}

/**
 * Convierte el documento ya parseado (JSON) en la lista de candidatos.
 *
 * No lanza por endpoints individuales mal formados: los cuenta en
 * `omitidos` y sigue con el resto, para que un solo endpoint raro no tumbe
 * la importación entera.
 */
export function parseOpenApi(doc: unknown, specUrl: string): SpecLeida {
  if (!doc || typeof doc !== "object") {
    throw new Error("El documento no es un JSON válido de OpenAPI/Swagger.");
  }
  const d = doc as Record<string, unknown>;
  const esSwagger2 = typeof d.swagger === "string" && d.swagger.startsWith("2");
  const esOpenApi3 = typeof d.openapi === "string" && d.openapi.startsWith("3");
  if (!esSwagger2 && !esOpenApi3) {
    throw new Error(
      "No parece un documento OpenAPI 3 ni Swagger 2 (falta 'openapi' o 'swagger').",
    );
  }

  const definiciones = esSwagger2
    ? ((d.definitions as Record<string, unknown>) ?? {})
    : ((d.components as { schemas?: Record<string, unknown> } | undefined)?.schemas ?? {});

  const base = esSwagger2
    ? baseUrlDeSwagger2(d as { host?: string; basePath?: string; schemes?: string[] }, specUrl)
    : baseUrlDeOpenApi3(d as { servers?: { url?: string }[] }, specUrl);

  const paths = (d.paths as Record<string, Record<string, unknown>>) ?? {};
  const usados = new Set<string>();
  const endpoints: EndpointCandidato[] = [];
  let omitidos = 0;

  for (const [ruta, item] of Object.entries(paths)) {
    if (!item || typeof item !== "object") continue;
    const paramsComunes = (item as { parameters?: Parametro[] }).parameters ?? [];

    for (const metodo of METODOS) {
      const op = (item as Record<string, unknown>)[metodo] as
        | {
            operationId?: string;
            summary?: string;
            description?: string;
            parameters?: Parametro[];
            requestBody?: unknown;
            deprecated?: boolean;
          }
        | undefined;
      if (!op) continue;

      try {
        const params = [...paramsComunes, ...(op.parameters ?? [])];
        const deParams = propiedadesDeParametros(params, definiciones);
        const deBody = esOpenApi3
          ? propiedadesDeRequestBody(op.requestBody, definiciones)
          : { properties: {}, required: [] };
        // Swagger 2 mezcla el body dentro de `parameters` (in: 'body'), ya
        // recogido por `propiedadesDeParametros`.

        const schema = {
          type: "object",
          properties: { ...deParams.properties, ...deBody.properties },
          required: [...new Set([...deParams.required, ...deBody.required])],
        };

        const base =
          sanear(op.operationId ?? "") || sanear(`${metodo}_${ruta}`);
        const name = nombreUnico(base, usados);

        endpoints.push({
          method: metodo.toUpperCase() as Uppercase<Metodo>,
          path: ruta,
          name,
          description:
            op.summary || op.description || `${metodo.toUpperCase()} ${ruta}`,
          schema,
        });
      } catch {
        omitidos++; // un endpoint raro no debe tumbar la importación entera
      }
    }
  }

  return {
    baseUrlSugerida: base.sugerida,
    baseUrlDeclarada: base.declarada,
    endpoints,
    omitidos,
  };
}

/** Descarga y parsea un spec por su URL. Solo JSON — ver nota arriba. */
export async function leerSpecDesdeUrl(specUrl: string): Promise<SpecLeida> {
  const res = await fetch(specUrl, {
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`La URL respondió ${res.status}`);
  }
  const texto = await res.text();
  let doc: unknown;
  try {
    doc = JSON.parse(texto);
  } catch {
    throw new Error(
      "La respuesta no es JSON. Si tu Swagger solo sirve YAML, busca la variante " +
        "en JSON (suele estar en la misma URL con .json, o en /openapi.json).",
    );
  }
  return parseOpenApi(doc, specUrl);
}
