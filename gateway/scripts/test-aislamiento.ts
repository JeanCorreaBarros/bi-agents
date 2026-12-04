/**
 * Prueba de que cada usuario solo ve SUS agentes.
 *
 * No se conforma con mirar el código: crea usuarios de verdad en la base,
 * crea un agente con cada uno y llama a las rutas del panel tal cual las
 * llamaría un navegador, con la cookie de sesión de cada quien. Si el
 * aislamiento se rompiera, aquí se ve.
 *
 *   npm run test:aislamiento
 *
 * Los usuarios y agentes que crea llevan el prefijo `zz-test-` y se borran al
 * terminar, incluso si algo falla. Si aun así quedara algo suelto, se puede
 * volver a correr sin problema: cada ejecución usa nombres nuevos.
 *
 * ⚠ Ojo en LOCAL: mientras no hay ningún usuario en la base, el panel deja
 * entrar con ADMIN_PASSWORD. Al crear usuarios esa puerta se cierra, y al
 * borrarlos vuelve a abrirse. Si la prueba se corta a la mitad y te quedas
 * fuera del panel, `npm run hacer-propietario` te dice cómo salir.
 */

import "dotenv/config";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/db";
import { cookieDeSesion, hashPassword, ADMIN_COOKIE } from "../src/lib/admin-auth";
import type { SesionAdmin } from "../src/lib/admin-auth";

import { GET as listarAgentes, POST as crearAgente } from "../src/app/api/admin/apps/route";
import { PATCH as editarAgente, DELETE as borrarAgente } from "../src/app/api/admin/apps/[id]/route";
import { POST as guardarClave } from "../src/app/api/admin/apps/[id]/key/route";
import { POST as guardarTool } from "../src/app/api/admin/apps/[id]/tools/route";
import { POST as guardarMcp } from "../src/app/api/admin/apps/[id]/mcp/route";
import { POST as guardarRegla } from "../src/app/api/admin/apps/[id]/rules/route";
import { GET as verHistorial, DELETE as borrarHistorial } from "../src/app/api/admin/apps/[id]/history/route";
import { GET as verClaves, POST as crearClaveApi } from "../src/app/api/admin/apps/[id]/consumers/route";
import { GET as verAuditoria } from "../src/app/api/admin/apps/[id]/toolcalls/route";
import { POST as codigoEscritorio } from "../src/app/api/admin/apps/[id]/desktop/route";
import { GET as verResumen } from "../src/app/api/admin/overview/route";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

/** Marca de esta ejecución, para no chocar con nada que ya exista. */
const MARCA = `zz-test-${Date.now().toString(36)}`;

/* ---------- utilidades ---------- */

async function crearUsuario(sufijo: string, role: string) {
  return prisma.adminUser.create({
    data: {
      username: `${MARCA}-${sufijo}`,
      name: `Test ${sufijo}`,
      passwordHash: hashPassword("no-se-usa-en-esta-prueba"),
      role,
      empresaId: "principal",
    },
  });
}

/** Una petición con la cookie de sesión de ese usuario, como la del navegador. */
async function comoUsuario(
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
    ...(init.body !== undefined
      ? { body: JSON.stringify(init.body) }
      : {}),
  });
}

const param = (id: string) => ({ params: Promise.resolve({ id }) });

(async () => {
  const creados: string[] = []; // ids de usuario, para limpiar al final

  try {
    /* ============ preparación ============ */
    console.log(`\n--- preparación (marca ${MARCA}) ---`);

    const ana = await crearUsuario("ana", "admin");
    const beto = await crearUsuario("beto", "admin");
    const jefa = await crearUsuario("jefa", "owner");
    const miron = await crearUsuario("miron", "viewer");
    creados.push(ana.id, beto.id, jefa.id, miron.id);
    ok(true, "cuatro usuarios: ana(admin) beto(admin) jefa(owner) miron(viewer)");

    // Cada uno crea su agente por la ruta real, no metiendo filas a mano.
    const nuevo = (quien: string) => ({
      slug: `${MARCA}-${quien}`,
      name: `Agente de ${quien}`,
      provider: "openai",
      model: "gpt-4o",
      systemPrompt: "prueba",
    });

    const r1 = await crearAgente(await comoUsuario(ana, "/api/admin/apps", { method: "POST", body: nuevo("ana") }));
    const r2 = await crearAgente(await comoUsuario(beto, "/api/admin/apps", { method: "POST", body: nuevo("beto") }));
    ok(r1.status === 200 && r2.status === 200, "ana y beto pueden crear su agente");

    const agenteAna = (await r1.json()).id as string;
    const agenteBeto = (await r2.json()).id as string;

    const enBase = await prisma.app.findUnique({
      where: { id: agenteAna },
      select: { ownerId: true },
    });
    ok(enBase?.ownerId === ana.id, "el agente nace a nombre de quien lo creó");

    /* ============ la lista solo trae lo tuyo ============ */
    console.log("\n--- qué ve cada uno ---");

    const listaDe = async (u: typeof ana) => {
      const res = await listarAgentes(await comoUsuario(u, "/api/admin/apps"));
      const d = await res.json();
      return (d.apps as { id: string }[]).map((a) => a.id);
    };

    const deAna = await listaDe(ana);
    const deBeto = await listaDe(beto);
    const deJefa = await listaDe(jefa);

    ok(deAna.includes(agenteAna), "ana ve el suyo");
    ok(!deAna.includes(agenteBeto), "ana NO ve el de beto");
    ok(deBeto.includes(agenteBeto), "beto ve el suyo");
    ok(!deBeto.includes(agenteAna), "beto NO ve el de ana");
    ok(
      deJefa.includes(agenteAna) && deJefa.includes(agenteBeto),
      "la propietaria ve los dos",
    );

    const resumen = await verResumen(await comoUsuario(ana, "/api/admin/overview"));
    const filas = (await resumen.json()).agentes as { id: string }[];
    ok(
      filas.some((f) => f.id === agenteAna) &&
        !filas.some((f) => f.id === agenteBeto),
      "el resumen de portada tampoco mezcla agentes ajenos",
    );

    /* ============ tocar lo ajeno: 404 ============ */
    console.log("\n--- ana intenta manipular el agente de beto ---");

    const ajeno = async (
      nombre: string,
      fn: (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => Promise<Response>,
      opciones: { method?: string; body?: unknown; url?: string } = {},
    ) => {
      const req = await comoUsuario(ana, opciones.url ?? `/api/admin/apps/${agenteBeto}`, {
        method: opciones.method ?? "POST",
        body: opciones.body,
      });
      const res = await fn(req, param(agenteBeto));
      ok(res.status === 404, `${nombre} → 404 (recibido ${res.status})`);
    };

    await ajeno("editar", editarAgente, { method: "PATCH", body: { name: "secuestrado" } });
    await ajeno("borrar", borrarAgente, { method: "DELETE" });
    await ajeno("guardar clave del proveedor", guardarClave, { body: { provider: "openai", key: "sk-x" } });
    await ajeno("añadir herramienta", guardarTool, {
      body: { name: "t", description: "d", endpoint: "http://x", schema: "{}" },
    });
    await ajeno("añadir servidor MCP", guardarMcp, { body: { name: "m", url: "http://x" } });
    await ajeno("añadir regla", guardarRegla, { body: { eventType: "e", instruction: "i" } });
    await ajeno("ver historial", verHistorial, { method: "GET" });
    await ajeno("borrar historial", borrarHistorial, { method: "DELETE" });
    await ajeno("ver claves de API", verClaves, { method: "GET" });
    await ajeno("crear clave de API", crearClaveApi, { body: { name: "robada" } });
    await ajeno("ver auditoría", verAuditoria, { method: "GET" });
    await ajeno("sacar código de escritorio", codigoEscritorio, { body: { equipo: "pc" } });

    const sigueIgual = await prisma.app.findUnique({
      where: { id: agenteBeto },
      select: { name: true },
    });
    ok(sigueIgual?.name === "Agente de beto", "el agente de beto quedó intacto");

    /* ============ el rol viewer mira y no toca ============ */
    console.log("\n--- rol viewer ---");

    const creaViewer = await crearAgente(
      await comoUsuario(miron, "/api/admin/apps", { method: "POST", body: nuevo("miron") }),
    );
    ok(creaViewer.status === 403, `viewer no puede crear agentes (${creaViewer.status})`);

    // Se le regala uno para comprobar que, aun siendo suyo, no puede tocarlo.
    await prisma.app.update({ where: { id: agenteAna }, data: { ownerId: miron.id } });
    const editaViewer = await editarAgente(
      await comoUsuario(miron, `/api/admin/apps/${agenteAna}`, { method: "PATCH", body: { name: "x" } }),
      param(agenteAna),
    );
    ok(editaViewer.status === 403, `viewer no puede editar ni lo suyo (${editaViewer.status})`);

    const borraViewer = await borrarAgente(
      await comoUsuario(miron, `/api/admin/apps/${agenteAna}`, { method: "DELETE" }),
      param(agenteAna),
    );
    ok(borraViewer.status === 403, `viewer no puede borrar (${borraViewer.status})`);
    await prisma.app.update({ where: { id: agenteAna }, data: { ownerId: ana.id } });

    /* ============ reasignar dueño ============ */
    console.log("\n--- reasignar ---");

    const intentoAdmin = await editarAgente(
      await comoUsuario(ana, `/api/admin/apps/${agenteAna}`, { method: "PATCH", body: { ownerId: ana.id } }),
      param(agenteAna),
    );
    ok(intentoAdmin.status === 403, `un admin no puede reasignar dueños (${intentoAdmin.status})`);

    const intentoJefa = await editarAgente(
      await comoUsuario(jefa, `/api/admin/apps/${agenteAna}`, { method: "PATCH", body: { ownerId: beto.id } }),
      param(agenteAna),
    );
    ok(intentoJefa.status === 200, `la propietaria sí puede reasignar (${intentoJefa.status})`);

    const trasReasignar = await listaDe(ana);
    ok(!trasReasignar.includes(agenteAna), "tras reasignarlo, ana deja de verlo");
    ok((await listaDe(beto)).includes(agenteAna), "y beto empieza a verlo");

    /* ============ agentes sin dueño ============ */
    console.log("\n--- sin dueño ---");

    await prisma.app.update({ where: { id: agenteAna }, data: { ownerId: null } });
    ok(!(await listaDe(beto)).includes(agenteAna), "un agente sin dueño no lo ve un admin");
    ok((await listaDe(jefa)).includes(agenteAna), "pero la propietaria sí lo ve");

    /* ============ borrar al usuario no borra sus agentes ============ */
    console.log("\n--- se va un usuario ---");

    await prisma.app.update({ where: { id: agenteBeto }, data: { ownerId: beto.id } });
    await prisma.adminUser.delete({ where: { id: beto.id } });
    creados.splice(creados.indexOf(beto.id), 1);

    const huerfano = await prisma.app.findUnique({
      where: { id: agenteBeto },
      select: { ownerId: true },
    });
    ok(huerfano !== null, "al borrar a beto, su agente NO se borra");
    ok(huerfano?.ownerId === null, "queda sin dueño, a la vista de la propietaria");
  } finally {
    /* ---------- limpieza ---------- */
    console.log("\n--- limpieza ---");
    const borradosApps = await prisma.app.deleteMany({
      where: { slug: { startsWith: MARCA } },
    });
    const borradosUsers = await prisma.adminUser.deleteMany({
      where: { username: { startsWith: MARCA } },
    });
    console.log(
      `Borrados ${borradosApps.count} agente(s) y ${borradosUsers.count} usuario(s) de prueba.`,
    );

    const quedan = await prisma.adminUser.count();
    if (quedan === 0) {
      console.log("La base vuelve a quedar sin usuarios: el panel local sigue entrando con ADMIN_PASSWORD.");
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
