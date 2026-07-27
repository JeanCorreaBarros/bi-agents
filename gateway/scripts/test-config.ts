/**
 * Tests de las piezas de configuración y seguridad que ya existían pero no
 * estaban cubiertas: orígenes permitidos, límite de peticiones, cifrado,
 * catálogo de modelos, selección de proveedor y construcción de herramientas.
 *
 * Sin red y sin claves reales.
 */

import { parseOrigins, isOriginAllowed, corsHeaders } from "../src/lib/origins";
import { checkRateLimit } from "../src/lib/ratelimit";
import { encrypt, decrypt } from "../src/lib/crypto";
import { findModel, estimateCost, MODEL_CATALOG } from "../src/lib/models";
import { getModel } from "../src/lib/providers";
import { buildTools } from "../src/lib/tools";
import { buildSystem, type AppWithKeys } from "../src/lib/apps";
import type { AppTool } from "@prisma/client";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const pet = (origin?: string) =>
  new Request("https://gateway/api/chat", {
    headers: origin ? { origin } : {},
  });

const tool = (extra: Partial<AppTool>): AppTool =>
  ({
    id: "t",
    appId: "a",
    name: "consultar",
    description: "d",
    endpoint: "http://x",
    schema: '{"type":"object","properties":{}}',
    enabled: true,
    createdAt: new Date(),
    ...extra,
  }) as AppTool;

(async () => {
  /* ============ Orígenes permitidos ============ */
  console.log("\n--- orígenes ---");

  ok(parseOrigins("  a.com , b.com ,, ").length === 2, "limpia espacios y vacíos");
  ok(parseOrigins(null).length === 0, "sin configurar, lista vacía");

  ok(isOriginAllowed(pet("https://mitienda.com"), null), "sin restricción, pasa todo");
  ok(
    isOriginAllowed(pet("https://mitienda.com"), "https://mitienda.com"),
    "deja pasar el origen permitido",
  );
  ok(
    !isOriginAllowed(pet("https://malicioso.com"), "https://mitienda.com"),
    "bloquea un origen que no está en la lista",
  );
  ok(
    isOriginAllowed(pet(), "https://mitienda.com"),
    "sin cabecera Origin pasa (llamada servidor a servidor)",
  );

  const h = corsHeaders(pet("https://mitienda.com"), "https://mitienda.com");
  ok(
    h["Access-Control-Allow-Origin"] === "https://mitienda.com",
    "devuelve el origen concreto, no un comodín",
  );

  /* ============ Límite de peticiones ============ */
  console.log("\n--- límite de peticiones ---");

  const clave = `test:${Date.now()}`;
  ok(checkRateLimit(clave, 3).allowed, "1ª pasa");
  ok(checkRateLimit(clave, 3).allowed, "2ª pasa");
  ok(checkRateLimit(clave, 3).allowed, "3ª pasa");
  const cuarta = checkRateLimit(clave, 3);
  ok(!cuarta.allowed, "la 4ª se corta con el límite en 3");
  ok(cuarta.retryAfter > 0, "dice cuántos segundos esperar");
  ok(
    checkRateLimit(`otra:${Date.now()}`, 3).allowed,
    "el cupo es por app, no global",
  );
  ok(checkRateLimit(`sinlimite:${Date.now()}`, 0).allowed, "límite 0 = sin límite");

  /* ============ Cifrado de secretos ============ */
  console.log("\n--- cifrado ---");

  process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
  const secreto = "sk-proj-abc123-clave-de-prueba";
  const cifrado = encrypt(secreto);
  ok(!cifrado.includes(secreto), "el texto cifrado no contiene la clave");
  ok(decrypt(cifrado) === secreto, "descifra correctamente");
  ok(encrypt(secreto) !== encrypt(secreto), "dos cifrados dan resultados distintos");

  let manipulado = false;
  try {
    const [iv, tag, enc] = cifrado.split(".");
    decrypt(`${iv}.${tag}.${Buffer.from("otro").toString("base64")}${enc.slice(6)}`);
  } catch {
    manipulado = true;
  }
  ok(manipulado, "detecta si alguien manipuló el texto cifrado");

  /* ============ Catálogo de modelos ============ */
  console.log("\n--- modelos y costos ---");

  ok(!!findModel("openai", "gpt-5-nano"), "encuentra un modelo del catálogo");
  ok(findModel("openai", "inventado-x") === null, "modelo desconocido → null");
  ok(
    MODEL_CATALOG.openai.length > 0 && MODEL_CATALOG.anthropic.length > 0,
    "hay modelos de los dos proveedores",
  );

  const nano = findModel("openai", "gpt-5-nano")!;
  const barato = estimateCost(nano, 1_000_000);
  const caro = estimateCost(findModel("openai", "gpt-4o")!, 1_000_000);
  ok(barato > 0, "estima un costo");
  ok(caro > barato, "el modelo caro sale más caro que el barato");
  ok(estimateCost(nano, 0) === 0, "sin tokens, sin costo");

  /* ============ Selección de proveedor ============ */
  console.log("\n--- proveedor ---");

  ok(!!getModel("openai", "gpt-5-nano", "sk-falsa"), "construye un modelo de OpenAI");
  ok(!!getModel("anthropic", "claude-haiku-4-5", "sk-falsa"), "construye uno de Anthropic");
  let proveedorMalo = false;
  try {
    getModel("inventado", "x", "k");
  } catch {
    proveedorMalo = true;
  }
  ok(proveedorMalo, "un proveedor desconocido lanza error en vez de fallar raro");

  /* ============ Herramientas ============ */
  console.log("\n--- herramientas ---");

  ok("consultar" in buildTools([tool({})], null), "expone una herramienta activa");
  ok(
    !("consultar" in buildTools([tool({ enabled: false })], null)),
    "no expone las desconectadas",
  );
  ok(
    Object.keys(buildTools([tool({ schema: "{ esto no es json" })], null)).length === 0,
    "un schema roto se ignora en vez de tumbar el chat",
  );
  ok(
    Object.keys(buildTools([tool({ name: "a" }), tool({ name: "b" })], null)).length === 2,
    "varias herramientas a la vez",
  );

  /* ============ Longitud de las respuestas ============ */
  console.log("\n--- estilo de respuesta ---");

  const conEstilo = (e: string) =>
    ({ systemPrompt: "Eres el asistente.", responseStyle: e }) as AppWithKeys;

  const breve = buildSystem(conEstilo("breve"), null);
  ok(breve.includes("Eres el asistente."), "conserva el prompt de la app");
  ok(breve.includes("1-3 frases"), "'breve' pide frases cortas");
  ok(breve.includes("No saludes"), "'breve' corta el saludo repetido");
  ok(
    buildSystem(conEstilo("normal"), null) === "Eres el asistente.",
    "'normal' no añade nada (no gasta tokens de más)",
  );
  ok(
    buildSystem(conEstilo("detallado"), null).includes("detalle"),
    "'detallado' pide más contexto",
  );
  ok(
    buildSystem(conEstilo("inventado"), null) === "Eres el asistente.",
    "un estilo desconocido no rompe el prompt",
  );

  const conCtx = buildSystem(conEstilo("breve"), { carrito: 3 });
  ok(
    conCtx.includes("Contexto actual") && conCtx.includes("1-3 frases"),
    "el estilo y el contexto de la app conviven",
  );

  console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
  process.exit(fallos === 0 ? 0 : 1);
})();
