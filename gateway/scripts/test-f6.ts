/**
 * Tests de F6: errores del proveedor, logs, moderación y respaldo.
 *
 * Todo sin red y sin claves: los fallos del proveedor se simulan con las
 * clases de error reales del SDK, y los intentos de streaming con iteradores
 * de mentira. Se puede correr en cualquier momento sin gastar un céntimo.
 */

import { APICallError, RetryError, LoadAPIKeyError, NoSuchModelError } from "ai";
import { clasificarFallo } from "../src/lib/provider-errors";
import { streamConRespaldo, type Intento } from "../src/lib/chat-stream";
import { revisarEntrada, textoDelUltimoMensaje } from "../src/lib/moderation";
import { log } from "../src/lib/log";
import type { AppWithKeys } from "../src/lib/apps";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const apiError = (statusCode: number) =>
  new APICallError({
    message: "el proveedor dijo que no",
    url: "https://api.x/v1",
    requestBodyValues: {},
    statusCode,
    isRetryable: statusCode >= 500,
  });

/** App mínima para los filtros. */
const appDe = (extra: Partial<AppWithKeys>) =>
  ({
    slug: "test",
    moderation: false,
    moderationMaxChars: 0,
    moderationBlocklist: null,
    ...extra,
  }) as AppWithKeys;

/** Lee un ReadableStream entero como texto. */
async function leer(s: ReadableStream<Uint8Array>): Promise<string> {
  const dec = new TextDecoder();
  let out = "";
  const r = s.getReader();
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    out += dec.decode(value);
  }
  return out;
}

const deTexto = (etiqueta: string, partes: string[]): Intento => ({
  etiqueta,
  abrir: async function* () {
    for (const p of partes) yield p;
  },
});

const queFalla = (etiqueta: string, e: unknown, tras: string[] = []): Intento => ({
  etiqueta,
  abrir: async function* () {
    for (const p of tras) yield p;
    throw e;
  },
});

(async () => {
  /* ============ 1. Clasificación de errores del proveedor ============ */
  console.log("\n--- errores del proveedor ---");

  ok(clasificarFallo(apiError(429)).tipo === "cuota", "429 → cuota");
  ok(clasificarFallo(apiError(429)).status === 429, "cuota devuelve 429 al cliente");
  ok(clasificarFallo(apiError(429)).reintentable, "cuota justifica el respaldo");

  ok(clasificarFallo(apiError(401)).tipo === "sin_clave", "401 → clave rechazada");
  ok(!clasificarFallo(apiError(401)).reintentable, "clave mala NO cambia de proveedor");

  ok(clasificarFallo(apiError(404)).tipo === "modelo", "404 → modelo inexistente");
  ok(clasificarFallo(apiError(400)).tipo === "peticion", "400 → petición inválida");
  ok(clasificarFallo(apiError(503)).tipo === "proveedor_caido", "503 → proveedor caído");
  ok(clasificarFallo(apiError(503)).reintentable, "caída justifica el respaldo");

  ok(
    clasificarFallo(new LoadAPIKeyError({ message: "falta" })).tipo === "sin_clave",
    "LoadAPIKeyError → sin clave",
  );
  ok(
    clasificarFallo(
      new NoSuchModelError({ modelId: "x", modelType: "languageModel" }),
    ).tipo === "modelo",
    "NoSuchModelError → modelo",
  );

  const abort = new Error("abortado");
  abort.name = "AbortError";
  ok(clasificarFallo(abort).tipo === "timeout", "AbortError → timeout");
  ok(clasificarFallo(new Error("fetch failed")).tipo === "proveedor_caido", "red caída → proveedor caído");

  // RetryError debe mirar el último error real, no quedarse en la envoltura
  const reintento = new RetryError({
    message: "sin reintentos",
    reason: "maxRetriesExceeded",
    errors: [apiError(429)],
  });
  ok(clasificarFallo(reintento).tipo === "cuota", "RetryError mira el error de dentro");

  // El mensaje al usuario nunca filtra el detalle del proveedor
  const f = clasificarFallo(apiError(500));
  ok(!f.mensaje.includes("el proveedor dijo que no"), "el usuario no ve el error crudo");
  ok(f.detalle.includes("el proveedor dijo que no"), "pero sí queda en el detalle del log");

  /* ============ 2. Logs sin datos sensibles ============ */
  console.log("\n--- logs ---");

  const original = console.log;
  let capturado = "";
  console.log = (s: string) => { capturado = s; };
  log.info("prueba", {
    app: "tienda",
    ms: 12,
    message: "hola, mi tarjeta es 4111 1111 1111 1111",
    apiKey: "sk-secreta",
    context: { usuario: "juan" },
    tokens: 40,
  });
  console.log = original;

  const j = JSON.parse(capturado);
  ok(j.evento === "prueba" && j.app === "tienda" && j.tokens === 40, "el log lleva los metadatos");
  ok(j.message === "[omitido]", "el contenido del mensaje NO se registra");
  ok(j.apiKey === "[omitido]", "la clave NO se registra");
  ok(j.context === "[omitido]", "el contexto de la app NO se registra");
  ok(!capturado.includes("4111"), "nada del texto del usuario acaba en el log");
  ok(typeof j.ts === "string" && j.nivel === "info", "lleva marca de tiempo y nivel");

  /* ============ 3. Moderación ============ */
  console.log("\n--- moderación ---");

  const largo = await revisarEntrada(
    appDe({ moderationMaxChars: 10 }), "0123456789ABC", null, "t",
  );
  ok(!largo.permitido, "corta los mensajes demasiado largos");
  ok(largo.mensaje!.includes("10"), "le dice al usuario cuál es el límite");

  const corto = await revisarEntrada(appDe({ moderationMaxChars: 10 }), "hola", null, "t");
  ok(corto.permitido, "deja pasar lo que cabe");

  const lista = appDe({ moderationBlocklist: "competidora\nano" });
  ok(
    !(await revisarEntrada(lista, "¿qué opinas de Competidora?", null, "t")).permitido,
    "bloquea un término de la lista, sin importar mayúsculas",
  );
  // La trampa clásica: "ano" dentro de "planos" en una app de planimetría.
  ok(
    (await revisarEntrada(lista, "necesito los planos del piso 3", null, "t")).permitido,
    "NO bloquea 'planos' por contener 'ano' (busca palabras enteras)",
  );
  ok(
    (await revisarEntrada(lista, "hablemos de precios", null, "t")).permitido,
    "deja pasar lo que no está en la lista",
  );
  ok(
    (await revisarEntrada(appDe({}), "cualquier cosa", null, "t")).permitido,
    "sin configuración, no molesta",
  );

  ok(
    textoDelUltimoMensaje([{ role: "user", content: "hola" }]) === "hola",
    "lee el mensaje de texto simple",
  );
  ok(
    textoDelUltimoMensaje([
      { role: "user", content: [{ type: "text", text: "mira" }, { type: "image", image: "..." }] },
    ]) === "mira",
    "lee el texto aunque venga con una imagen adjunta",
  );
  ok(
    textoDelUltimoMensaje([{ role: "assistant", content: "respuesta" }]) === "",
    "ignora si el último no es del usuario",
  );

  /* ============ 4. Streaming con respaldo ============ */
  console.log("\n--- respaldo de proveedor ---");

  const base = {
    bufferizar: false,
    esReintentable: (e: unknown) => clasificarFallo(e).reintentable,
    mensajeDeFallo: (e: unknown) => clasificarFallo(e).mensaje,
  };

  ok(
    (await leer(streamConRespaldo({ ...base, intentos: [deTexto("a", ["Hola ", "mundo"])] })))
      === "Hola mundo",
    "camino normal: transmite tal cual",
  );

  // El principal cae con 503 antes de emitir → entra el respaldo
  let usoRespaldo = false;
  const conRespaldo = await leer(
    streamConRespaldo({
      ...base,
      intentos: [queFalla("openai", apiError(503)), deTexto("anthropic", ["Respuesta ", "del respaldo"])],
      alFallo: (_e, _x, quedan) => { usoRespaldo = quedan; },
    }),
  );
  ok(conRespaldo === "Respuesta del respaldo", "si el principal se cae, responde el respaldo");
  ok(usoRespaldo, "y queda registrado que se recurrió a él");

  // Clave mala: NO tiene sentido cambiar de proveedor
  const claveMala = await leer(
    streamConRespaldo({
      ...base,
      intentos: [queFalla("openai", apiError(401)), deTexto("anthropic", ["no debería salir"])],
    }),
  );
  ok(!claveMala.includes("no debería salir"), "con la clave mal NO salta al respaldo");
  ok(claveMala.includes("administrador"), "y avisa de que hay que revisar la configuración");

  // Falla a mitad de frase: no se puede reempezar sin quedar incoherente
  const aMitad = await leer(
    streamConRespaldo({
      ...base,
      intentos: [queFalla("openai", apiError(503), ["Tu pedido va "]), deTexto("anthropic", ["OTRA COSA"])],
    }),
  );
  ok(aMitad.startsWith("Tu pedido va "), "conserva lo que ya se había escrito");
  ok(!aMitad.includes("OTRA COSA"), "no pega la respuesta de otro proveedor a media frase");
  ok(aMitad.includes("no está disponible"), "cierra con un aviso claro");

  // Sin respaldo configurado
  ok(
    (await leer(streamConRespaldo({ ...base, intentos: [queFalla("openai", apiError(503))] })))
      .includes("unos minutos"),
    "sin respaldo, mensaje claro en vez de romperse",
  );

  /* ============ 5. Moderación de salida ============ */
  console.log("\n--- moderación de salida ---");

  let bloqueada = false;
  const salidaMala = await leer(
    streamConRespaldo({
      ...base,
      bufferizar: true,
      intentos: [deTexto("a", ["Te recomiendo ", "Competidora"])],
      revisarSalida: async (t) =>
        t.includes("Competidora")
          ? { permitido: false, mensaje: "Prefiero no responder a eso." }
          : { permitido: true },
      alBloquearSalida: () => { bloqueada = true; },
    }),
  );
  ok(salidaMala === "Prefiero no responder a eso.", "la respuesta filtrada NO llega al usuario");
  ok(bloqueada, "el bloqueo queda registrado");

  const salidaBuena = await leer(
    streamConRespaldo({
      ...base,
      bufferizar: true,
      intentos: [deTexto("a", ["Todo ", "correcto"])],
      revisarSalida: async () => ({ permitido: true }),
    }),
  );
  ok(salidaBuena === "Todo correcto", "si pasa el filtro, se envía entera");

  /* ============ 6. Limpieza garantizada ============ */
  console.log("\n--- limpieza ---");

  let cerrado = 0;
  await leer(
    streamConRespaldo({ ...base, intentos: [deTexto("a", ["ok"])], alTerminar: () => { cerrado++; } }),
  );
  ok(cerrado === 1, "cierra las sesiones MCP en el camino normal");

  cerrado = 0;
  await leer(
    streamConRespaldo({ ...base, intentos: [queFalla("a", apiError(500))], alTerminar: () => { cerrado++; } }),
  );
  ok(cerrado === 1, "las cierra TAMBIÉN si el proveedor revienta");

  console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
  process.exit(fallos === 0 ? 0 : 1);
})();
