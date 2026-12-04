/**
 * Prueba que la pantalla de Configuración hace lo que dice.
 *
 *   npm run test:configuracion
 *
 * Nace de una revisión incómoda: de las seis pestañas, varias guardaban
 * valores que después no leía nadie. El proveedor por defecto no se aplicaba
 * al crear un agente, la retención de auditoría no borraba nada, el webhook
 * no se llamaba nunca y los datos de la empresa no salían en ningún sitio.
 * Esto comprueba que ya no es así — llamando a las rutas de verdad, no
 * mirando el código.
 *
 * Levanta un servidor HTTP local de usar y tirar para hacer de webhook, así
 * que se puede comprobar que el aviso SALE, no solo que no revienta.
 *
 * Deja la base como estaba: guarda los ajustes al empezar y los restaura al
 * terminar, incluso si algo falla.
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
import { limpiarAuditoria } from "../src/lib/audit";
import { ajustesDelGateway } from "../src/lib/ajustes";

import { POST as crearAgente } from "../src/app/api/admin/apps/route";
import { GET as verAjustes, PATCH as guardarAjustes } from "../src/app/api/admin/gateway/route";
import { PATCH as guardarNotificaciones } from "../src/app/api/admin/notificaciones/route";
import { POST as probarWebhook } from "../src/app/api/admin/notificaciones/probar/route";
import { PATCH as guardarEmpresa } from "../src/app/api/admin/empresa/route";
import { GET as verMarca } from "../src/app/api/marca/route";
import { GET as verAvisos } from "../src/app/api/admin/health/route";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const MARCA = `zz-cfg-${Date.now().toString(36)}`;

/* ---------- utilidades ---------- */

async function peticion(
  u: { id: string; username: string; name: string; role: string },
  url: string,
  init: { method?: string; body?: unknown } = {},
): Promise<NextRequest> {
  const sesion: SesionAdmin = {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role as SesionAdmin["role"],
    legado: false, empresaId: "principal",
  };
  const cookie = await cookieDeSesion(sesion);
  return new NextRequest(`http://localhost:3000${url}`, {
    method: init.method ?? "GET",
    headers: {
      cookie: `${ADMIN_COOKIE}=${cookie}`,
      "Content-Type": "application/json",
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

/** Servidor de usar y tirar que apunta lo que le llega. */
function servidorDePrueba(): Promise<{
  url: string;
  recibidos: unknown[];
  cerrar: () => Promise<void>;
}> {
  const recibidos: unknown[] = [];
  const server = http.createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (c) => (cuerpo += c));
    req.on("end", () => {
      try {
        recibidos.push(JSON.parse(cuerpo));
      } catch {
        recibidos.push(cuerpo);
      }
      res.writeHead(200).end("ok");
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const dir = server.address();
      const puerto = typeof dir === "object" && dir ? dir.port : 0;
      resolve({
        url: `http://127.0.0.1:${puerto}/webhook`,
        recibidos,
        cerrar: () =>
          new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

/** Espera a que se cumpla algo, para lo que ocurre en segundo plano. */
async function esperarA(cond: () => boolean, ms = 3000): Promise<boolean> {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return cond();
}

(async () => {
  // Los ajustes actuales, para devolverlos como estaban.
  const original = await prisma.adminSettings.findUnique({
    where: { id: "principal" },
  });
  let jefaId = "";
  const webhook = await servidorDePrueba();

  try {
    const jefa = await prisma.adminUser.create({
      data: {
        username: `${MARCA}-jefa`,
        name: "Jefa de prueba",
        empresaId: "principal",
        passwordHash: hashPassword("no-se-usa"),
        role: "owner",
      },
    });
    jefaId = jefa.id;

    /* ============ parámetros del gateway ============ */
    console.log("\n--- parámetros del gateway ---");

    const guardar = await guardarAjustes(
      await peticion(jefa, "/api/admin/gateway", {
        method: "PATCH",
        body: {
          defaultProvider: "openai",
          defaultModel: "gpt-4o-mini",
          defaultRateLimit: 7,
          auditRetentionDays: 1,
          avisoCostoMensual: 0,
        },
      }),
    );
    ok(guardar.status === 200, `se guardan los parámetros (${guardar.status})`);

    const leidos = await (await verAjustes(await peticion(jefa, "/api/admin/gateway"))).json();
    ok(leidos.defaultProvider === "openai", "los devuelve tal cual se guardaron");

    // Lo que de verdad importa: que el agente NAZCA con ellos.
    const r = await crearAgente(
      await peticion(jefa, "/api/admin/apps", {
        method: "POST",
        body: { slug: `${MARCA}-agente`, name: "Agente de prueba" },
      }),
    );
    ok(r.status === 200, `se crea un agente sin decir proveedor ni modelo (${r.status})`);
    const agenteId = (await r.json()).id as string;

    const creado = await prisma.app.findUnique({
      where: { id: agenteId },
      select: { provider: true, model: true, rateLimitPerMin: true },
    });
    ok(creado?.provider === "openai", `hereda el proveedor por defecto (${creado?.provider})`);
    ok(creado?.model === "gpt-4o-mini", `hereda el modelo por defecto (${creado?.model})`);
    ok(creado?.rateLimitPerMin === 7, `hereda el límite por defecto (${creado?.rateLimitPerMin})`);

    /* ============ retención de auditoría ============ */
    console.log("\n--- retención de auditoría ---");

    const haceTresDias = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await prisma.toolCallLog.create({
      data: { appId: agenteId, tool: "viejo", ok: true, createdAt: haceTresDias },
    });
    await prisma.toolCallLog.create({
      data: { appId: agenteId, tool: "reciente", ok: true },
    });

    const borrados = await limpiarAuditoria();
    ok(borrados >= 1, `borra lo caducado (${borrados} registro/s)`);

    const quedan = await prisma.toolCallLog.findMany({
      where: { appId: agenteId },
      select: { tool: true },
    });
    ok(
      quedan.length === 1 && quedan[0].tool === "reciente",
      "y respeta lo que todavía no caduca",
    );

    /* ============ webhook ============ */
    console.log("\n--- webhook ---");

    await guardarNotificaciones(
      await peticion(jefa, "/api/admin/notificaciones", {
        method: "PATCH",
        body: { webhookUrl: webhook.url, avisarCuota: true },
      }),
    );

    const prueba = await probarWebhook(
      await peticion(jefa, "/api/admin/notificaciones/probar", { method: "POST" }),
    );
    const resPrueba = await prueba.json();
    ok(resPrueba.ok === true, `el botón de probar llega al webhook (${resPrueba.detalle})`);
    ok(
      webhook.recibidos.some(
        (x) => (x as { evento?: string }).evento === "prueba",
      ),
      "y el servidor recibe el aviso de prueba",
    );

    // Un suceso real, no un botón: crear un agente tiene que avisar.
    const r2 = await crearAgente(
      await peticion(jefa, "/api/admin/apps", {
        method: "POST",
        body: { slug: `${MARCA}-agente2`, name: "Segundo agente" },
      }),
    );
    ok(r2.status === 200, "se crea un segundo agente");
    const llego = await esperarA(() =>
      webhook.recibidos.some(
        (x) => (x as { evento?: string }).evento === "agente_creado",
      ),
    );
    ok(llego, "crear un agente dispara el webhook de verdad");

    /* ============ aviso de gasto ============ */
    console.log("\n--- aviso de gasto ---");

    // Consumo suficiente para pasarse de un umbral muy bajo.
    await prisma.usageLog.create({
      data: {
        appId: agenteId,
        inputTokens: 2_000_000,
        outputTokens: 2_000_000,
        totalTokens: 4_000_000,
      },
    });
    await guardarAjustes(
      await peticion(jefa, "/api/admin/gateway", {
        method: "PATCH",
        body: { avisoCostoMensual: 0.01 },
      }),
    );

    const conAviso = await (await verAvisos(await peticion(jefa, "/api/admin/health"))).json();
    ok(
      conAviso.avisos.some((a: { texto: string }) => a.texto.includes("este mes")),
      "avisa cuando un agente pasa del gasto fijado",
    );

    // Y que el interruptor de Notificaciones lo apague de verdad.
    await guardarNotificaciones(
      await peticion(jefa, "/api/admin/notificaciones", {
        method: "PATCH",
        body: { avisarCuota: false },
      }),
    );
    const sinAviso = await (await verAvisos(await peticion(jefa, "/api/admin/health"))).json();
    ok(
      !sinAviso.avisos.some((a: { texto: string }) => a.texto.includes("este mes")),
      "y el interruptor de Notificaciones lo apaga",
    );

    /* ============ empresa ============ */
    console.log("\n--- empresa ---");

    await guardarEmpresa(
      await peticion(jefa, "/api/admin/empresa", {
        method: "PATCH",
        // La ruta recibe `nombre`/`nit`, no los nombres de columna.
        body: { nombre: "Mom Colombia SAS", nit: "900.123-4" },
      }),
    );

    const marca = await (await verMarca(await peticion(jefa, "/api/marca"))).json();
    ok(marca.empresa === "Mom Colombia SAS", "el nombre llega a la marca del panel");
    ok(
      !("empresaNit" in marca) && Object.keys(marca).length === 1,
      "y la ruta pública NO expone nada más que el nombre",
    );
  } finally {
    /* ---------- limpieza ---------- */
    console.log("\n--- limpieza ---");
    await webhook.cerrar();

    const apps = await prisma.app.deleteMany({
      where: { slug: { startsWith: MARCA } },
    });
    const users = await prisma.adminUser.deleteMany({
      where: { username: { startsWith: MARCA } },
    });

    // Los ajustes vuelven a ser los de antes de la prueba.
    if (original) {
      const { id: _id, updatedAt: _u, ...datos } = original;
      await prisma.adminSettings.update({ where: { id: "principal" }, data: datos });
    } else {
      await prisma.adminSettings.deleteMany({ where: { id: "principal" } });
    }

    console.log(
      `Borrados ${apps.count} agente(s) y ${users.count} usuario(s); ajustes restaurados.`,
    );
    if (jefaId) {
      const ajustes = await ajustesDelGateway();
      console.log(`Proveedor por defecto tras restaurar: ${ajustes.defaultProvider}`);
    }
  }

  console.log(fallos === 0 ? "\nTodo en orden." : `\n${fallos} prueba(s) FALLARON.`);
  process.exitCode = fallos === 0 ? 0 : 1;
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
