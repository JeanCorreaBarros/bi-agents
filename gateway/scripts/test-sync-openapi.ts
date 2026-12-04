/**
 * Prueba de `POST /api/apps/sync-openapi` — la sincronización server-to-server
 * que una app puede llamar sola, sin entrar al panel — y, de paso, prueba de
 * regresión de `guardarEndpointsImportados` (src/lib/api-import.ts): al
 * extraerla del panel para compartirla con esta ruta nueva, el importador de
 * siempre tiene que seguir comportándose exactamente igual.
 *
 *   npm run test:sync-openapi
 *
 * Levanta un servidor HTTP local que sirve un documento OpenAPI de mentira.
 * Crea sus propios datos (marcados `zz-sync-`) y los borra al terminar.
 */

import "dotenv/config";
import http from "http";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/db";
import {
  cookieDeSesion,
  hashPassword,
  ADMIN_COOKIE,
  type SesionAdmin,
} from "../src/lib/admin-auth";
import { generarClave, hashDeClave, prefijoVisible } from "../src/lib/api-keys";
import { POST as sincronizar } from "../src/app/api/apps/sync-openapi/route";
import { POST as importarDesdePanel } from "../src/app/api/admin/apps/[id]/api-import/route";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const MARCA = `zz-sync-${Date.now().toString(36)}`;

function servidorDeSwagger(): Promise<{ base: string; cerrar: () => Promise<void> }> {
  // El 'servers' es un placeholder sin cambiar a propósito: es exactamente el
  // caso real que motivó combinarConElServidorReal en lib/openapi.ts, y esta
  // prueba confirma que la sincronización tampoco cae en la trampa.
  const doc = {
    openapi: "3.0.0",
    servers: [{ url: "https://esto-es-un-placeholder-que-nadie-cambio.com/api" }],
    paths: {
      "/productos": {
        get: {
          operationId: "listarProductos",
          summary: "Lista productos",
          parameters: [{ name: "q", in: "query", schema: { type: "string" } }],
        },
      },
      "/pedidos": {
        post: {
          operationId: "crearPedido",
          summary: "Crea un pedido",
          requestBody: {
            content: {
              "application/json": {
                schema: { type: "object", properties: { total: { type: "number" } } },
              },
            },
          },
        },
      },
    },
  };

  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/openapi.json")) {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(doc));
      return;
    }
    res.writeHead(404).end();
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

const sync = (specUrl: string, token: string, extra: Record<string, unknown> = {}) =>
  sincronizar(
    new NextRequest("http://localhost:3000/api/apps/sync-openapi", {
      method: "POST",
      headers: { "x-app-token": token, "Content-Type": "application/json" },
      body: JSON.stringify({ specUrl, ...extra }),
    }),
  );

(async () => {
  const swagger = await servidorDeSwagger();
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
    const specUrl = `${swagger.base}/openapi.json`;

    /* ============ autenticación ============ */
    console.log("\n--- autenticación ---");

    const rSinToken = await sync(specUrl, "token-que-no-existe");
    ok(rSinToken.status === 401, `token inválido → 401 (${rSinToken.status})`);

    // Una clave agk_ (consumidor de chat) NO debe autenticar esto: es para
    // hablar con el agente, no para reconfigurarlo.
    const claveChat = generarClave();
    await prisma.apiConsumer.create({
      data: {
        appId,
        name: "Consumidor de chat",
        keyHash: hashDeClave(claveChat),
        keyPrefix: prefijoVisible(claveChat),
      },
    });
    const rConClaveChat = await sync(specUrl, claveChat);
    ok(
      rConClaveChat.status === 401,
      `una clave agk_ de chat NO sirve para sincronizar (${rConClaveChat.status})`,
    );

    /* ============ primera sincronización ============ */
    console.log("\n--- primera sincronización ---");

    const r1 = await sync(specUrl, app.appToken);
    ok(r1.status === 200, `sincroniza con el appToken real (${r1.status})`);
    const d1 = await r1.json();
    ok(d1.creados === 2, `crea los 2 endpoints del documento (${d1.creados})`);
    ok(
      !d1.baseUrl.includes("esto-es-un-placeholder"),
      `ignora el 'servers' del documento y usa el servidor real (${d1.baseUrl})`,
    );
    // El origen es el del servidor real; la ruta ("/api") sí es la que el
    // documento declara — de ahí solo se descarta el DOMINIO del placeholder.
    ok(
      d1.baseUrl === `${swagger.base}/api`,
      `origen real + ruta declarada (${d1.baseUrl})`,
    );

    const grupo1 = await prisma.apiImportada.findFirst({ where: { appId } });
    ok(grupo1?.soloLectura === true, "el grupo nace con el candado de solo lectura puesto");

    const [toolGet, toolPost] = await Promise.all([
      prisma.appTool.findUnique({ where: { appId_name: { appId, name: "listarproductos" } } }),
      prisma.appTool.findUnique({ where: { appId_name: { appId, name: "crearpedido" } } }),
    ]);
    ok(toolGet?.enabled === true, "el GET nace activado por defecto");
    ok(toolPost?.enabled === false, "el POST nace desactivado por defecto (no es GET)");

    /* ============ el humano activa el POST, y se reimporta ============ */
    console.log("\n--- se conserva lo que ya se activó ---");

    await prisma.appTool.update({ where: { id: toolPost!.id }, data: { enabled: true } });

    const r2 = await sync(specUrl, app.appToken);
    const d2 = await r2.json();
    ok(d2.actualizados === 2, `la segunda vez actualiza, no crea (${d2.actualizados})`);
    ok(d2.creados === 0, "no crea duplicados al repetir la misma URL");

    const grupos = await prisma.apiImportada.findMany({ where: { appId } });
    ok(grupos.length === 1, `sigue habiendo un solo grupo, no uno por sincronización (${grupos.length})`);

    const postTrasSync = await prisma.appTool.findUnique({ where: { id: toolPost!.id } });
    ok(postTrasSync?.enabled === true, "el POST activado a mano SIGUE activado tras reimportar");

    /* ============ regresión: el panel se sigue comportando igual ============ */
    console.log("\n--- regresión: el importador del panel (tras el refactor) ---");

    const jefa = await prisma.adminUser.create({
      data: {
        username: `${MARCA}-jefa`,
        name: "Jefa de prueba",
        passwordHash: hashPassword("no-se-usa"),
        role: "owner",
      },
    });
    const peticionPanel = async (body: unknown) => {
      const sesion: SesionAdmin = {
        id: jefa.id,
        username: jefa.username,
        name: jefa.name,
        role: "owner",
        legado: false, empresaId: "principal",
      };
      const cookie = await cookieDeSesion(sesion);
      return importarDesdePanel(
        new NextRequest(`http://localhost:3000/api/admin/apps/${appId}/api-import`, {
          method: "POST",
          headers: { cookie: `${ADMIN_COOKIE}=${cookie}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: appId }) },
      );
    };

    // Un nombre que ya usa una herramienta MANUAL: el panel debe seguir
    // omitiéndolo, no pisarlo. Es el caso que más le costaría a un refactor
    // descuidado.
    await prisma.appTool.create({
      data: { appId, name: "colision", description: "manual", endpoint: "http://x", schema: "{}" },
    });
    const rPanel = await peticionPanel({
      name: "Grupo del panel",
      baseUrl: swagger.base,
      soloLectura: false,
      seleccionados: [
        { method: "GET", path: "/x", name: "colision", description: "d", schema: {}, enabled: true },
        { method: "GET", path: "/y", name: "nuevo_del_panel", description: "d", schema: {}, enabled: true },
      ],
    });
    const dPanel = await rPanel.json();
    ok(dPanel.creados === 1, `el panel sigue creando lo nuevo (${dPanel.creados})`);
    ok(
      dPanel.omitidosPorNombre.includes("colision"),
      "y sigue omitiendo lo que choca con una herramienta manual, sin pisarla",
    );
    const manualIntacta = await prisma.appTool.findUnique({
      where: { appId_name: { appId, name: "colision" } },
    });
    ok(manualIntacta?.endpoint === "http://x", "la herramienta manual quedó exactamente igual");
  } finally {
    /* ---------- limpieza ---------- */
    console.log("\n--- limpieza ---");
    await swagger.cerrar();
    if (appId) await prisma.app.delete({ where: { id: appId } }); // cascada
    const u = await prisma.adminUser.deleteMany({ where: { username: { startsWith: MARCA } } });
    console.log(`agente y datos de prueba borrados (${u.count} usuario/s de prueba)`);
  }

  console.log(fallos === 0 ? "\nTodo en orden." : `\n${fallos} prueba(s) FALLARON.`);
  process.exitCode = fallos === 0 ? 0 : 1;
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
