/**
 * Tests de los MCPs integrados (F8) y su mini-servidor JSON-RPC.
 * Sin red: se llama al handler directamente con Requests sintéticos.
 */

import crypto from "crypto";
import { crearServidorMcp } from "../src/lib/mcp-server";
import {
  rutaSegura,
  raizDeApp,
  firmar,
  firmaValida,
} from "../src/lib/archivos";
import { CATALOGO_MCP } from "../src/lib/mcp-catalog";
import { firmarJwt, parseServiceAccount } from "../src/lib/google-sa";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const handler = crearServidorMcp("prueba", [
  {
    name: "sumar",
    description: "suma dos números",
    inputSchema: { type: "object", properties: { a: {}, b: {} } },
    run: async (args, ctx) => ({
      total: Number(args.a) + Number(args.b),
      quien: ctx.userKey || null,
    }),
  },
]);

const pedir = (body: unknown, headers: Record<string, string> = {}) =>
  handler(
    new Request("http://x/api/mcp/prueba", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );

async function main() {
  // initialize
  const ini = await (await pedir({ jsonrpc: "2.0", id: 1, method: "initialize" })).json();
  ok(ini.result?.protocolVersion === "2025-06-18", "initialize negocia protocolo");

  // tools/list
  const lista = await (await pedir({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  ok(lista.result?.tools?.[0]?.name === "sumar", "tools/list devuelve la herramienta");

  // tools/call con identidad
  const r = await (
    await pedir(
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "sumar", arguments: { a: 2, b: 3 } } },
      { "x-user-key": "user-99" },
    )
  ).json();
  ok(r.result?.structuredContent?.total === 5, "tools/call ejecuta y devuelve structuredContent");
  ok(r.result?.structuredContent?.quien === "user-99", "la identidad (x-user-key) llega a la herramienta");

  // herramienta desconocida y notificaciones
  const mala = await (await pedir({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "nada" } })).json();
  ok(Boolean(mala.error), "herramienta desconocida → error JSON-RPC");
  const notif = await pedir({ jsonrpc: "2.0", method: "notifications/initialized" });
  ok(notif.status === 202, "notificación (sin id) → 202");

  // rutas seguras del almacén de archivos, ya por agente
  const appA = { slug: "tienda", filesDir: null };
  const appB = { slug: "planos", filesDir: null };
  const raizA = raizDeApp(appA);
  const raizB = raizDeApp(appB);

  ok(Boolean(rutaSegura(raizA, "reportes/2026")), "ruta relativa normal permitida");
  let corto = false;
  try {
    rutaSegura(raizA, "../fuera");
  } catch {
    corto = true;
  }
  ok(corto, "ruta con .. rechazada");

  // Cada agente en su carpeta: sin configurar nada, no se pisan.
  ok(raizA !== raizB, "dos agentes sin configurar tienen carpetas distintas");
  ok(raizA.endsWith("tienda"), "por defecto la carpeta lleva el slug del agente");

  // Con carpeta propia configurada, manda esa.
  const propia = raizDeApp({ slug: "tienda", filesDir: "/data/mis-archivos" });
  ok(
    propia.replace(/\\/g, "/").endsWith("/data/mis-archivos"),
    "la carpeta configurada del agente tiene prioridad",
  );

  // Un agente no puede escaparse a la carpeta de otro.
  let aislado = false;
  try {
    rutaSegura(raizA, "../planos/secreto.xlsx");
  } catch {
    aislado = true;
  }
  ok(aislado, "un agente no puede escribir en la carpeta de otro");

  // Links de descarga firmados
  ok(firmaValida("tienda", "informe.xlsx", firmar("tienda", "informe.xlsx")), "la firma correcta vale");
  ok(!firmaValida("tienda", "informe.xlsx", "inventada"), "una firma inventada no vale");
  ok(
    !firmaValida("tienda", "otro.xlsx", firmar("tienda", "informe.xlsx")),
    "la firma de un archivo no sirve para otro",
  );
  ok(
    !firmaValida("planos", "informe.xlsx", firmar("tienda", "informe.xlsx")),
    "la firma de un agente no sirve para otro",
  );

  // la herramienta recibe las cabeceras de SU petición (no de otra)
  const conCabecera = crearServidorMcp("cred", [
    {
      name: "quien",
      description: "d",
      inputSchema: { type: "object", properties: {} },
      run: async (_a, ctx) => ({ cred: ctx.headers.get("x-google-sa") }),
    },
  ]);
  const llamar = (cred: string) =>
    conCabecera(
      new Request("http://x", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-google-sa": cred },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 9,
          method: "tools/call",
          params: { name: "quien", arguments: {} },
        }),
      }),
    );
  // Dos peticiones a la vez con credenciales distintas: cada una debe ver la suya.
  const [a, b] = await Promise.all([llamar("cuenta-A"), llamar("cuenta-B")]);
  const ja = await a.json();
  const jb = await b.json();
  ok(
    ja.result?.structuredContent?.cred === "cuenta-A" &&
      jb.result?.structuredContent?.cred === "cuenta-B",
    "peticiones concurrentes no se cruzan las credenciales",
  );

  // catálogo: integrados con path y sin key
  ok(CATALOGO_MCP.length >= 4, "el catálogo trae al menos 4 entradas");
  ok(
    CATALOGO_MCP.every((c) => c.integradoPath || c.url),
    "toda entrada del catálogo sabe a dónde apunta",
  );

  /* ---------- F9: cuenta de servicio de Google (sin red) ---------- */

  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const sa = {
    client_email: "agente@proyecto.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  };

  const jwt = firmarJwt(sa, "https://www.googleapis.com/auth/spreadsheets");
  const [h, c, f] = jwt.split(".");
  const claims = JSON.parse(Buffer.from(c, "base64url").toString());
  ok(JSON.parse(Buffer.from(h, "base64url").toString()).alg === "RS256", "JWT firmado con RS256");
  ok(claims.iss === sa.client_email, "el JWT va a nombre de la cuenta de servicio");
  ok(claims.exp - claims.iat === 3600, "el JWT caduca en 1 hora");
  ok(
    crypto
      .createVerify("RSA-SHA256")
      .update(`${h}.${c}`)
      .verify(publicKey, Buffer.from(f, "base64url")),
    "la firma del JWT verifica con la clave pública",
  );

  let saMal = false;
  try {
    parseServiceAccount("{}");
  } catch {
    saMal = true;
  }
  ok(saMal, "cuenta de servicio sin client_email/private_key se rechaza");

  process.exit(fallos ? 1 : 0);
}
main();
