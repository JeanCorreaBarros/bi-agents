/**
 * Prueba de la importación de Swagger/OpenAPI y de que las herramientas
 * importadas hablan REST de verdad (método, ruta con parámetros, query vs.
 * cuerpo), sin dejar de comprobar que las herramientas de siempre —creadas a
 * mano— siguen llamándose EXACTAMENTE igual que antes (POST + `{args}}`).
 *
 *   npm run test:api-import
 *
 * Levanta un servidor HTTP local para verificar que la llamada que hace el
 * gateway es la que se espera: qué método, qué URL, qué cuerpo. Crea sus
 * propios datos en la base (marcados `zz-api-` ) y los borra al terminar,
 * incluso si algo falla.
 */

import "dotenv/config";
import http from "http";
import { parseOpenApi } from "../src/lib/openapi";
import { buildTools } from "../src/lib/tools";
import { encrypt } from "../src/lib/crypto";
import { prisma } from "../src/lib/db";
import type { ToolConApiImportada } from "../src/lib/apps";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const MARCA = `zz-api-${Date.now().toString(36)}`;

/* ============ 1. Parseo de OpenAPI 3 ============ */

console.log("\n--- parseo OpenAPI 3 ---");

const openapi3 = {
  openapi: "3.0.0",
  servers: [{ url: "/v1" }],
  paths: {
    "/clientes/{id}": {
      get: {
        operationId: "obtenerCliente",
        summary: "Consulta un cliente por id",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "incluirPedidos", in: "query", schema: { type: "boolean" } },
        ],
      },
      delete: {
        operationId: "borrarCliente",
        summary: "Borra un cliente",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      },
    },
    "/clientes": {
      post: {
        operationId: "crearCliente",
        summary: "Crea un cliente nuevo",
        requestBody: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ClienteNuevo" },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      ClienteNuevo: {
        type: "object",
        required: ["nombre"],
        properties: { nombre: { type: "string" }, email: { type: "string" } },
      },
    },
  },
};

const leido3 = parseOpenApi(openapi3, "https://api.miapp.com/openapi.json");
ok(leido3.baseUrlSugerida === "https://api.miapp.com/v1", `arma la URL base desde 'servers' relativo (${leido3.baseUrlSugerida})`);
ok(leido3.endpoints.length === 3, `encuentra los 3 endpoints (${leido3.endpoints.length})`);

/* --- el 'servers' del documento NO manda sobre el servidor real ---
   Este es el caso que rompió en producción: `servers` traía el marcador de
   posición "https://tu-dominio.com/api" sin cambiar, y las herramientas se
   guardaron apuntando a un dominio inexistente. */
const conPlaceholder = {
  ...openapi3,
  servers: [{ url: "https://tu-dominio.com/api" }],
};
const leidoLocal = parseOpenApi(conPlaceholder, "http://localhost:3001/api/openapi");
ok(
  leidoLocal.baseUrlSugerida === "http://localhost:3001/api",
  `usa el servidor del que se leyó, no el declarado (${leidoLocal.baseUrlSugerida})`,
);
ok(
  leidoLocal.baseUrlDeclarada === "https://tu-dominio.com/api",
  "pero informa qué declaraba, para poder avisar en el panel",
);

// Puerto y esquema del servidor real, con la ruta del documento.
const leidoPuerto = parseOpenApi(
  { ...openapi3, servers: [{ url: "https://produccion.com/v2" }] },
  "http://192.168.1.50:8080/openapi.json",
);
ok(
  leidoPuerto.baseUrlSugerida === "http://192.168.1.50:8080/v2",
  `conserva host y puerto reales, y la ruta declarada (${leidoPuerto.baseUrlSugerida})`,
);

// Sin `servers`: al menos el origen real, que es mejor que nada.
const sinServers = parseOpenApi(
  { ...openapi3, servers: undefined },
  "https://api.miapp.com/openapi.json",
);
ok(
  sinServers.baseUrlSugerida === "https://api.miapp.com",
  `sin 'servers' usa el origen del documento (${sinServers.baseUrlSugerida})`,
);

// Los nombres van en minúscula: `sanear()` los normaliza para que sirvan como
// identificador de herramienta en cualquier proveedor.
const getCliente = leido3.endpoints.find((e) => e.name === "obtenercliente");
ok(getCliente?.method === "GET", "el GET queda como GET");
ok(getCliente?.path === "/clientes/{id}", "conserva {id} en la ruta, sin tocarlo");
ok(
  Object.keys(getCliente?.schema.properties as object).sort().join(",") === "id,incluirPedidos",
  "junta el parámetro de ruta y el de query en un solo schema",
);

const crearCliente = leido3.endpoints.find((e) => e.name === "crearcliente");
const propsCrear = crearCliente?.schema.properties as Record<string, unknown>;
ok(Boolean(propsCrear?.nombre) && Boolean(propsCrear?.email), "resuelve el $ref del cuerpo (POST)");
ok((crearCliente?.schema.required as string[])?.includes("nombre"), "conserva el 'required' del cuerpo");

/* ============ 2. Parseo de Swagger 2.0 ============ */

console.log("\n--- parseo Swagger 2.0 ---");

const swagger2 = {
  swagger: "2.0",
  host: "api.viejo.com",
  basePath: "/api",
  schemes: ["https"],
  paths: {
    "/pedidos/{id}": {
      get: {
        operationId: "verPedido",
        parameters: [{ name: "id", in: "path", required: true, type: "string" }],
      },
    },
  },
  definitions: {},
};

const leido2 = parseOpenApi(swagger2, "https://donde-sea.com/swagger.json");
ok(
  leido2.baseUrlSugerida === "https://donde-sea.com/api",
  `también aquí manda el servidor real, con el basePath declarado (${leido2.baseUrlSugerida})`,
);
ok(
  leido2.baseUrlDeclarada === "https://api.viejo.com/api",
  "y se informa lo que declaraba host+basePath+scheme",
);
ok(leido2.endpoints.length === 1 && leido2.endpoints[0].method === "GET", "lee Swagger 2.0 igual que OpenAPI 3");

/* ============ 3. Ejecución real: GET, POST, candado, legado ============ */

console.log("\n--- ejecución (servidor local) ---");

type Recibida = { method: string; url: string; body: string; headers: http.IncomingHttpHeaders };
const recibidas: Recibida[] = [];

function servidorDePrueba(): Promise<{ base: string; cerrar: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      recibidas.push({ method: req.method ?? "", url: req.url ?? "", body, headers: req.headers });
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: true }));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const dir = server.address();
      const puerto = typeof dir === "object" && dir ? dir.port : 0;
      resolve({
        base: `http://127.0.0.1:${puerto}`,
        cerrar: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

(async () => {
  const servidor = await servidorDePrueba();
  let appId = "";

  try {
    const app = await prisma.app.create({
      data: {
        slug: `${MARCA}-agente`,
        name: "Agente de prueba",
        provider: "openai",
        model: "gpt-4o",
        systemPrompt: "prueba",
        appToken: `${MARCA}-token`,
      },
    });
    appId = app.id;

    // Dos grupos: uno con el candado puesto (para comprobar que bloquea) y
    // otro sin él (para poder ejercitar un POST de verdad). Con uno solo no se
    // pueden probar las dos cosas: el candado, bien puesto, tumba el POST.
    const grupo = await prisma.apiImportada.create({
      data: {
        appId,
        name: "API de prueba (solo lectura)",
        baseUrl: servidor.base,
        soloLectura: true,
        authCipher: encrypt("Authorization: Bearer secreto-123"),
      },
    });

    const grupoEscritura = await prisma.apiImportada.create({
      data: {
        appId,
        name: "API de prueba (escritura)",
        baseUrl: servidor.base,
        soloLectura: false,
        authCipher: encrypt("Authorization: Bearer secreto-123"),
      },
    });

    const toolGet = await prisma.appTool.create({
      data: {
        appId,
        apiImportadaId: grupo.id,
        name: "obtener_cliente",
        description: "Consulta un cliente",
        endpoint: `${servidor.base}/clientes/{id}`,
        schema: JSON.stringify({ type: "object", properties: { id: { type: "string" }, incluir: { type: "string" } } }),
        method: "GET",
        enabled: true,
      },
    });

    const toolPost = await prisma.appTool.create({
      data: {
        appId,
        apiImportadaId: grupoEscritura.id,
        name: "crear_cliente",
        description: "Crea un cliente",
        endpoint: `${servidor.base}/clientes`,
        schema: JSON.stringify({ type: "object", properties: { nombre: { type: "string" } } }),
        method: "POST",
        enabled: true,
      },
    });

    // Un DELETE activo, pero el grupo tiene el candado de solo lectura puesto.
    const toolDelete = await prisma.appTool.create({
      data: {
        appId,
        apiImportadaId: grupo.id,
        name: "borrar_cliente",
        description: "Borra un cliente",
        endpoint: `${servidor.base}/clientes/{id}`,
        schema: JSON.stringify({ type: "object", properties: { id: { type: "string" } } }),
        method: "DELETE",
        enabled: true,
      },
    });

    // Herramienta MANUAL, de las de siempre: sin apiImportadaId.
    const toolManual = await prisma.appTool.create({
      data: {
        appId,
        name: "herramienta_manual",
        description: "Una herramienta de siempre",
        endpoint: `${servidor.base}/legado`,
        schema: JSON.stringify({ type: "object", properties: { x: { type: "string" } } }),
        // method nace "POST" por el @default del esquema — no se especifica.
        enabled: true,
      },
    });

    // Así es como llega desde la base: cada herramienta con SU grupo, que es
    // de donde salen el candado y la cabecera de autenticación.
    const conGrupo = <T extends { id: string }>(
      t: T,
      g: { authCipher: string | null; soloLectura: boolean },
    ) => ({ ...t, apiImportada: { authCipher: g.authCipher, soloLectura: g.soloLectura } });

    const appTools = [
      conGrupo(toolGet, grupo),
      conGrupo(toolPost, grupoEscritura),
      conGrupo(toolDelete, grupo),
      { ...toolManual, apiImportada: null },
    ] as unknown as ToolConApiImportada[];

    const tools = buildTools(appTools, "secreto-de-la-app");

    ok(Boolean(tools["obtener_cliente"]), "el GET queda disponible para el modelo");
    ok(
      Boolean(tools["crear_cliente"]),
      "el POST queda disponible cuando su grupo NO tiene el candado",
    );
    ok(
      tools["borrar_cliente"] === undefined,
      "el DELETE NO queda disponible: el candado de solo lectura lo bloquea aunque esté activo",
    );
    ok(Boolean(tools["herramienta_manual"]), "la herramienta manual sigue disponible");

    // --- GET: sustituye {id} en la ruta y manda el resto por query ---
    await tools["obtener_cliente"].execute?.({ id: "42", incluir: "pedidos" }, {} as never);
    const rGet = recibidas.at(-1)!;
    ok(rGet.method === "GET", `la llamada fue GET (${rGet.method})`);
    ok(rGet.url === "/clientes/42?incluir=pedidos", `sustituye la ruta y manda el resto por query (${rGet.url})`);
    ok(rGet.body === "", "un GET no lleva cuerpo");
    ok(
      rGet.headers.authorization === "Bearer secreto-123",
      "manda la autenticación guardada al importar, descifrada",
    );

    // --- POST: cuerpo JSON tal cual, sin envolver en {args} ---
    await tools["crear_cliente"].execute?.({ nombre: "Ana" }, {} as never);
    const rPost = recibidas.at(-1)!;
    ok(rPost.method === "POST", "la llamada fue POST");
    ok(rPost.body === JSON.stringify({ nombre: "Ana" }), `el cuerpo va tal cual, sin {args} (${rPost.body})`);

    // --- Legado: EXACTAMENTE como antes de este cambio ---
    await tools["herramienta_manual"].execute?.({ x: "y" }, {} as never);
    const rManual = recibidas.at(-1)!;
    ok(rManual.method === "POST", "la manual sigue siendo POST");
    ok(
      rManual.body === JSON.stringify({ args: { x: "y" } }),
      `la manual sigue envolviendo en {args}, sin cambios (${rManual.body})`,
    );
    ok(
      rManual.headers["x-tool-secret"] === "secreto-de-la-app",
      "la manual sigue mandando el toolSecret de la app",
    );
    ok(
      rManual.headers.authorization === undefined,
      "la manual NO manda la autenticación de ninguna API importada",
    );
  } finally {
    await servidor.cerrar();
    if (appId) {
      await prisma.app.delete({ where: { id: appId } }); // cascada: borra tools y el grupo
    }
    console.log("\n--- limpieza ---");
    console.log("agente, herramientas y grupo de prueba borrados");
  }

  console.log(fallos === 0 ? "\nTodo en orden." : `\n${fallos} prueba(s) FALLARON.`);
  process.exitCode = fallos === 0 ? 0 : 1;
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
