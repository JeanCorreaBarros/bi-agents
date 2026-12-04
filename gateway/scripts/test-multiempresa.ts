/**
 * Prueba de aislamiento ENTRE EMPRESAS y del panel /master.
 *
 * Crea dos empresas de verdad (Alfa y Beta), cada una con su propietario y su
 * agente, y llama a las rutas reales con la cookie de cada una. Comprueba que
 * ninguna puede ver, tocar ni descubrir nada de la otra; que suspender una
 * empresa la deja fuera; que el plan limita los agentes; que el registro crea
 * una empresa nueva; y que /master solo abre con su propia sesión.
 *
 *   npm run test:multiempresa
 *
 * Todo lo que crea lleva la marca `zz-me-` y se borra al terminar.
 */

import "dotenv/config";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/db";
import { ADMIN_COOKIE, cookieDeSesion, sesionActual, verificarAcceso, type SesionAdmin } from "../src/lib/admin-auth";
import { crearEmpresa, generarFacturas, inicioDeMes } from "../src/lib/empresas";
import { getAppByToken } from "../src/lib/apps";
import { MASTER_COOKIE, cookieMaster } from "../src/lib/master-auth";

import { GET as listarAgentes, POST as crearAgente } from "../src/app/api/admin/apps/route";
import { PATCH as editarAgente, DELETE as borrarAgente } from "../src/app/api/admin/apps/[id]/route";
import { GET as verHistorial } from "../src/app/api/admin/apps/[id]/history/route";
import { POST as guardarClave } from "../src/app/api/admin/apps/[id]/key/route";
import { GET as verResumen } from "../src/app/api/admin/overview/route";
import { GET as verUsuarios, PATCH as editarUsuario, DELETE as borrarUsuario } from "../src/app/api/admin/users/route";
import { GET as verEmpresa, PATCH as guardarEmpresa } from "../src/app/api/admin/empresa/route";
import { GET as verMarca } from "../src/app/api/marca/route";
import { POST as registrar } from "../src/app/api/admin/registro/route";
import { GET as resumenMaster } from "../src/app/api/master/resumen/route";
import { PATCH as editarEmpresaMaster } from "../src/app/api/master/empresas/[id]/route";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const MARCA = `zz-me-${Date.now().toString(36)}`;
const CLAVE = "clave-de-prueba-123";

async function peticion(
  s: SesionAdmin,
  url: string,
  init: { method?: string; body?: unknown } = {},
): Promise<NextRequest> {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: init.method ?? "GET",
    headers: {
      cookie: `${ADMIN_COOKIE}=${await cookieDeSesion(s)}`,
      "Content-Type": "application/json",
      "x-forwarded-for": `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

const param = (id: string) => ({ params: Promise.resolve({ id }) });

async function alta(nombre: string) {
  const { empresa, owner } = await crearEmpresa({
    empresa: `${MARCA} ${nombre}`,
    nombre: `Dueña ${nombre}`,
    username: `${MARCA}-${nombre.toLowerCase()}`,
    password: CLAVE,
  });
  const sesion: SesionAdmin = {
    id: owner.id,
    username: owner.username,
    name: `Dueña ${nombre}`,
    role: "owner",
    legado: false,
    empresaId: empresa.id,
  };
  return { empresa, sesion };
}

(async () => {
  const empresas: string[] = [];
  try {
    console.log(`\n--- preparación (marca ${MARCA}) ---`);
    const alfa = await alta("Alfa");
    const beta = await alta("Beta");
    empresas.push(alfa.empresa.id, beta.empresa.id);
    ok(true, "dos empresas creadas, cada una con su propietaria");

    const sus = await prisma.suscripcion.findUnique({ where: { empresaId: alfa.empresa.id }, include: { plan: true } });
    ok(sus?.estado === "prueba" && Boolean(sus.pruebaHasta), "cada empresa nace en prueba gratis");

    const nuevo = (q: string) => ({ slug: `${MARCA}-${q}`, name: `Agente ${q}`, provider: "openai", model: "gpt-4o", systemPrompt: "x" });
    const ra = await crearAgente(await peticion(alfa.sesion, "/api/admin/apps", { method: "POST", body: nuevo("alfa") }));
    const rb = await crearAgente(await peticion(beta.sesion, "/api/admin/apps", { method: "POST", body: nuevo("beta") }));
    ok(ra.status === 200 && rb.status === 200, "cada propietaria crea su agente");
    const agA = (await ra.json()).id as string;
    const agB = (await rb.json()).id as string;
    const filaA = await prisma.app.findUnique({ where: { id: agA }, select: { empresaId: true, appToken: true } });
    ok(filaA?.empresaId === alfa.empresa.id, "el agente queda en la empresa de quien lo crea");

    console.log("\n--- agentes: nada cruza de una empresa a otra ---");
    const listaA = (await (await listarAgentes(await peticion(alfa.sesion, "/api/admin/apps"))).json()).apps.map((a: { id: string }) => a.id);
    ok(listaA.includes(agA) && !listaA.includes(agB), "Alfa (propietaria) ve el suyo y NO el de Beta");

    const ed = await editarAgente(await peticion(alfa.sesion, `/api/admin/apps/${agB}`, { method: "PATCH", body: { name: "hackeado" } }), param(agB));
    ok(ed.status === 404, "Alfa no puede editar el agente de Beta (404, ni confirma que existe)");
    const del = await borrarAgente(await peticion(alfa.sesion, `/api/admin/apps/${agB}`, { method: "DELETE" }), param(agB));
    ok(del.status === 404, "Alfa no puede borrarlo");
    const hist = await verHistorial(await peticion(alfa.sesion, `/api/admin/apps/${agB}/history`), param(agB));
    ok(hist.status === 404, "Alfa no puede leer sus conversaciones");
    const key = await guardarClave(await peticion(alfa.sesion, `/api/admin/apps/${agB}/key`, { method: "POST", body: { provider: "openai", key: "sk-x" } }), param(agB));
    ok(key.status === 404, "Alfa no puede cambiarle la clave de API");
    const sigue = await prisma.app.findUnique({ where: { id: agB }, select: { name: true } });
    ok(sigue?.name === "Agente beta", "el agente de Beta sigue intacto");

    const resumen = await (await verResumen(await peticion(alfa.sesion, "/api/admin/overview"))).json();
    ok(!JSON.stringify(resumen).includes(agB), "el resumen de Alfa no menciona el agente de Beta");

    console.log("\n--- usuarios ---");
    const usuariosA = (await (await verUsuarios(await peticion(alfa.sesion, "/api/admin/users"))).json()).usuarios as { id: string }[];
    ok(usuariosA.length === 1 && usuariosA[0].id === alfa.sesion.id, "Alfa solo lista a su gente");
    const eu = await editarUsuario(await peticion(alfa.sesion, "/api/admin/users", { method: "PATCH", body: { id: beta.sesion.id, role: "viewer" } }));
    ok(eu.status === 404, "Alfa no puede cambiarle el rol a la dueña de Beta");
    await borrarUsuario(await peticion(alfa.sesion, `/api/admin/users?id=${beta.sesion.id}`, { method: "DELETE" }));
    ok((await prisma.adminUser.findUnique({ where: { id: beta.sesion.id } })) !== null, "ni borrarla");
    const reasig = await editarAgente(await peticion(alfa.sesion, `/api/admin/apps/${agA}`, { method: "PATCH", body: { ownerId: beta.sesion.id } }), param(agA));
    ok(reasig.status === 400, "Alfa no puede regalar su agente a alguien de Beta");

    console.log("\n--- datos de empresa ---");
    await guardarEmpresa(await peticion(alfa.sesion, "/api/admin/empresa", { method: "PATCH", body: { nit: "111-ALFA" } }));
    const empB = await (await verEmpresa(await peticion(beta.sesion, "/api/admin/empresa"))).json();
    ok(empB.nit !== "111-ALFA" && empB.nombre === `${MARCA} Beta`, "cada empresa tiene sus propios datos");
    const marcaB = await (await verMarca(await peticion(beta.sesion, "/api/marca"))).json();
    ok(marcaB.empresa === `${MARCA} Beta`, "la marca del panel es la de su empresa");

    console.log("\n--- límite del plan ---");
    await crearAgente(await peticion(alfa.sesion, "/api/admin/apps", { method: "POST", body: nuevo("alfa2") }));
    const tercero = await crearAgente(await peticion(alfa.sesion, "/api/admin/apps", { method: "POST", body: nuevo("alfa3") }));
    ok(tercero.status === 402, "el plan de prueba (2 agentes) no deja crear el tercero");

    console.log("\n--- registro público ---");
    const reg = await registrar(
      new NextRequest("http://localhost:3000/api/admin/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.9" },
        body: JSON.stringify({ empresa: `${MARCA} Gamma`, name: "Gamma", username: `${MARCA}-gamma`, password: CLAVE }),
      }),
    );
    ok(reg.status === 200, "registrarse crea la empresa");
    const gamma = await prisma.adminUser.findUnique({ where: { username: `${MARCA}-gamma` } });
    if (gamma?.empresaId) empresas.push(gamma.empresaId);
    ok(gamma?.role === "owner" && gamma.active && gamma.empresaId !== alfa.empresa.id && gamma.empresaId !== "principal", "con su propietario activo, en una empresa nueva");
    ok((reg.headers.get("set-cookie") ?? "").includes(ADMIN_COOKIE), "y entra con la sesión ya iniciada");

    console.log("\n--- /master ---");
    const sinSesion = await resumenMaster(new NextRequest("http://localhost:3000/api/master/resumen"));
    ok(sinSesion.status === 401, "sin sesión de master: 401");
    const comoDueña = await resumenMaster(await peticion(alfa.sesion, "/api/master/resumen"));
    ok(comoDueña.status === 401, "la propietaria de una empresa NO entra a /master");

    const conMaster = process.env.MASTER_USER && (process.env.MASTER_PASSWORD ?? "").length >= 12;
    const masterReq = (url: string, init: { method?: string; body?: unknown } = {}) =>
      new NextRequest(`http://localhost:3000${url}`, {
        method: init.method ?? "GET",
        headers: { cookie: `${MASTER_COOKIE}=${cookieMaster().valor}`, "Content-Type": "application/json" },
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      });
    if (!conMaster) {
      console.log("(sin MASTER_USER/MASTER_PASSWORD en .env: se saltan las pruebas con sesión de master)");
    } else {
      const res = await resumenMaster(masterReq("/api/master/resumen"));
      const d = await res.json();
      const ids = (d.empresas as { id: string }[]).map((e) => e.id);
      ok(res.status === 200 && ids.includes(alfa.empresa.id) && ids.includes(beta.empresa.id), "master ve todas las empresas");
      const filaAlfa = (d.empresas as { id: string; agentes: { total: number } }[]).find((e) => e.id === alfa.empresa.id);
      ok(filaAlfa?.agentes.total === 2, "y cuántos agentes tiene cada una");

      console.log("\n--- suspensión ---");
      await editarEmpresaMaster(masterReq(`/api/master/empresas/${beta.empresa.id}`, { method: "PATCH", body: { estado: "suspendida" } }), param(beta.empresa.id));
      const acceso = await verificarAcceso(beta.sesion.username, CLAVE);
      ok(!acceso.ok && acceso.motivo === "suspendida", "Beta suspendida no puede entrar");
      ok((await sesionActual(await peticion(beta.sesion, "/"))) === null, "su sesión abierta deja de valer");
      const tokenB = (await prisma.app.findUnique({ where: { id: agB }, select: { appToken: true } }))!.appToken;
      ok((await getAppByToken(tokenB)) === null, "y su agente deja de responder");
      ok((await getAppByToken(filaA!.appToken)) !== null, "el de Alfa sigue respondiendo");
      const p = await editarEmpresaMaster(masterReq("/api/master/empresas/principal", { method: "PATCH", body: { estado: "suspendida" } }), param("principal"));
      ok(p.status === 400, "la empresa principal no se puede suspender");

      console.log("\n--- facturación ---");
      await prisma.suscripcion.update({ where: { empresaId: alfa.empresa.id }, data: { estado: "activa" } });
      const mes = inicioDeMes();
      const g1 = await generarFacturas(mes);
      const g2 = await generarFacturas(mes);
      const facturasA = await prisma.factura.count({ where: { empresaId: alfa.empresa.id, periodo: mes } });
      ok(g1.creadas >= 1 && facturasA === 1, "se factura a la empresa con suscripción activa");
      ok(g2.creadas === 0, "generar dos veces no duplica");
      ok((await prisma.factura.count({ where: { empresaId: beta.empresa.id } })) === 0, "la que sigue en prueba no se factura");
    }
  } finally {
    console.log("\n--- limpieza ---");
    const extra = await prisma.empresa.findMany({ where: { nombre: { startsWith: MARCA } }, select: { id: true } });
    const ids = [...new Set([...empresas, ...extra.map((e) => e.id)])];
    await prisma.adminSettings.deleteMany({ where: { id: { in: ids } } });
    const borradas = await prisma.empresa.deleteMany({ where: { id: { in: ids } } });
    console.log(`Borradas ${borradas.count} empresa(s) de prueba (con sus usuarios, agentes y facturas).`);
  }

  console.log(fallos === 0 ? "\nTodo en orden." : `\n${fallos} prueba(s) FALLARON.`);
  process.exitCode = fallos === 0 ? 0 : 1;
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
