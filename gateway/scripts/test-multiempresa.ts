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
import { GET as verConsultas, PUT as guardarConsultas } from "../src/app/api/admin/apps/[id]/consultas/route";
import { herramientaDeConsulta } from "../src/lib/consultas";
import { getAppBySlug } from "../src/lib/apps";
import { planDeEmpresa } from "../src/lib/funciones-plan";
import { POST as crearTool } from "../src/app/api/admin/apps/[id]/tools/route";
import { POST as crearMcp } from "../src/app/api/admin/apps/[id]/mcp/route";
import { POST as codigoEscritorio } from "../src/app/api/admin/apps/[id]/desktop/route";
import { POST as crearUsuario } from "../src/app/api/admin/users/route";
import { GET as verHistorial } from "../src/app/api/admin/apps/[id]/history/route";
import { POST as guardarClave } from "../src/app/api/admin/apps/[id]/key/route";
import { GET as verResumen } from "../src/app/api/admin/overview/route";
import { GET as verUsuarios, PATCH as editarUsuario, DELETE as borrarUsuario } from "../src/app/api/admin/users/route";
import { GET as verEmpresa, PATCH as guardarEmpresa } from "../src/app/api/admin/empresa/route";
import { GET as verMarca } from "../src/app/api/marca/route";
import { POST as crearEmpresaMaster } from "../src/app/api/master/empresas/route";
import { GET as resumenMaster } from "../src/app/api/master/resumen/route";
import { GET as fichaMaster, PATCH as editarEmpresaMaster } from "../src/app/api/master/empresas/[id]/route";
import { POST as altaUsuarioMaster } from "../src/app/api/master/empresas/[id]/usuarios/route";
import { PATCH as editarUsuarioMaster, DELETE as borrarUsuarioMaster } from "../src/app/api/master/empresas/[id]/usuarios/[uid]/route";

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

    console.log("\n--- consultas entre agentes ---");
    const agA2 = (await prisma.app.findUnique({ where: { slug: `${MARCA}-alfa2` }, select: { id: true } }))!.id;
    const cands = await (await verConsultas(await peticion(alfa.sesion, `/api/admin/apps/${agA}/consultas`), param(agA))).json();
    const idsCand = (cands.candidatos as { id: string }[]).map((c) => c.id);
    ok(idsCand.includes(agA2) && !idsCand.includes(agB) && !idsCand.includes(agA), "solo ofrece compañeros de la misma empresa, sin él mismo");
    const cruzada = await guardarConsultas(await peticion(alfa.sesion, `/api/admin/apps/${agA}/consultas`, { method: "PUT", body: { ids: [agB] } }), param(agA));
    ok(cruzada.status === 400, "no se puede conectar con un agente de otra empresa");
    const deBeta = await guardarConsultas(await peticion(beta.sesion, `/api/admin/apps/${agA}/consultas`, { method: "PUT", body: { ids: [] } }), param(agA));
    ok(deBeta.status === 404, "Beta no puede tocar las consultas de un agente de Alfa");
    const buena = await guardarConsultas(await peticion(alfa.sesion, `/api/admin/apps/${agA}/consultas`, { method: "PUT", body: { ids: [agA2] } }), param(agA));
    ok(buena.status === 200, "Alfa conecta sus dos agentes");
    const appA = await getAppBySlug(`${MARCA}-alfa`);
    ok("consultar_agente" in (await herramientaDeConsulta(appA!, { traza: "test" })), "el agente recibe la herramienta consultar_agente");
    await prisma.app.update({ where: { id: agA2 }, data: { active: false } });
    ok(!("consultar_agente" in (await herramientaDeConsulta(appA!, { traza: "test" }))), "si el compañero está desactivado, no se ofrece");
    await prisma.app.update({ where: { id: agA }, data: { consultables: agB } });
    const appA2 = await getAppBySlug(`${MARCA}-alfa`);
    ok(!("consultar_agente" in (await herramientaDeConsulta(appA2!, { traza: "test" }))), "aunque se cuele el id de otra empresa en la base, no se ofrece");

    console.log("\n--- funciones según el plan ---");
    const susAntes = await prisma.suscripcion.findUnique({ where: { empresaId: alfa.empresa.id } });
    const basico = await prisma.plan.create({
      data: { codigo: `${MARCA}-basico`, nombre: "Básico de prueba", maxAgentes: 1, funciones: "" },
    });
    await prisma.suscripcion.update({ where: { empresaId: alfa.empresa.id }, data: { planId: basico.id } });
    try {
      const tool = await crearTool(await peticion(alfa.sesion, `/api/admin/apps/${agA}/tools`, { method: "POST", body: { name: "x", description: "x", endpoint: "https://example.com", schema: "{}" } }), param(agA));
      ok(tool.status === 402, "sin «Herramientas» en el plan no se pueden crear herramientas (402)");
      const mcpR = await crearMcp(await peticion(alfa.sesion, `/api/admin/apps/${agA}/mcp`, { method: "POST", body: { name: "x", url: "https://example.com" } }), param(agA));
      ok(mcpR.status === 402, "ni servidores MCP");
      const cons = await guardarConsultas(await peticion(alfa.sesion, `/api/admin/apps/${agA}/consultas`, { method: "PUT", body: { ids: [agA2] } }), param(agA));
      ok(cons.status === 402, "ni consultas entre agentes");
      const vaciar = await guardarConsultas(await peticion(alfa.sesion, `/api/admin/apps/${agA}/consultas`, { method: "PUT", body: { ids: [] } }), param(agA));
      ok(vaciar.status === 200, "pero sí quitarlas (apagar siempre se puede)");
      const pro = await editarAgente(await peticion(alfa.sesion, `/api/admin/apps/${agA}`, { method: "PATCH", body: { proactive: true } }), param(agA));
      ok(pro.status === 402, "ni encender la proactividad");
      const esc = await codigoEscritorio(await peticion(alfa.sesion, `/api/admin/apps/${agA}/desktop`, { method: "POST" }), param(agA));
      ok(esc.status === 402, "ni vincular la app de escritorio");
      const usr = await crearUsuario(await peticion(alfa.sesion, "/api/admin/users", { method: "POST", body: { username: `${MARCA}-otro`, name: "Otro", password: CLAVE, role: "admin" } }));
      ok(usr.status === 402, "ni invitar usuarios");
      const ag = await crearAgente(await peticion(alfa.sesion, "/api/admin/apps", { method: "POST", body: nuevo("alfa4") }));
      ok(ag.status === 402, "y con 1 agente de cupo no deja crear más");
      ok((await planDeEmpresa(alfa.empresa.id)).funciones.length === 0, "el plan de la empresa refleja lo que incluye");
    } finally {
      await prisma.suscripcion.update({ where: { empresaId: alfa.empresa.id }, data: { planId: susAntes!.planId } });
      await prisma.plan.delete({ where: { id: basico.id } });
    }

    console.log("\n--- /master ---");
    const sinSesion = await resumenMaster(new NextRequest("http://localhost:3000/api/master/resumen"));
    ok(sinSesion.status === 401, "sin sesión de master: 401");
    const comoDueña = await resumenMaster(await peticion(alfa.sesion, "/api/master/resumen"));
    ok(comoDueña.status === 401, "la propietaria de una empresa NO entra a /master");
    const intrusa = { empresa: `${MARCA} Intrusa`, nombre: "X", username: `${MARCA}-intrusa`, password: CLAVE };
    const altaAnonima = await crearEmpresaMaster(
      new NextRequest("http://localhost:3000/api/master/empresas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(intrusa),
      }),
    );
    ok(altaAnonima.status === 401, "sin sesión de master no se pueden crear empresas");
    const altaDueña = await crearEmpresaMaster(await peticion(alfa.sesion, "/api/master/empresas", { method: "POST", body: intrusa }));
    ok(altaDueña.status === 401, "la propietaria de una empresa tampoco puede crearlas");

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
      const alta = await crearEmpresaMaster(
        masterReq("/api/master/empresas", {
          method: "POST",
          body: { empresa: `${MARCA} Gamma`, nombre: "Gamma", username: `${MARCA}-Gamma`, password: CLAVE },
        }),
      );
      ok(alta.status === 200, "master crea una empresa nueva");
      const gamma = await prisma.adminUser.findUnique({ where: { username: `${MARCA}-gamma` } });
      if (gamma?.empresaId) empresas.push(gamma.empresaId);
      ok(
        gamma?.role === "owner" && gamma.active && gamma.empresaId !== alfa.empresa.id && gamma.empresaId !== "principal",
        "con su propietario activo, en una empresa nueva",
      );
      const entra = await verificarAcceso(`${MARCA}-gamma`, CLAVE);
      ok(entra.ok && entra.sesion.empresaId === gamma?.empresaId, "el propietario entra con su usuario y cae en SU empresa");
      const repetida = await crearEmpresaMaster(
        masterReq("/api/master/empresas", {
          method: "POST",
          body: { empresa: "Otra", nombre: "Otro", username: `${MARCA}-gamma`, password: CLAVE },
        }),
      );
      ok(repetida.status === 409, "no deja repetir un usuario que ya usa otra empresa");

      const res = await resumenMaster(masterReq("/api/master/resumen"));
      const d = await res.json();
      const ids = (d.empresas as { id: string }[]).map((e) => e.id);
      ok(res.status === 200 && ids.includes(alfa.empresa.id) && ids.includes(beta.empresa.id), "master ve todas las empresas");
      const filaAlfa = (d.empresas as { id: string; agentes: { total: number } }[]).find((e) => e.id === alfa.empresa.id);
      ok(filaAlfa?.agentes.total === 2, "y cuántos agentes tiene cada una");

      console.log("\n--- ficha de empresa en /master ---");
      const gId = gamma!.empresaId!;
      const pu = (uid: string) => ({ params: Promise.resolve({ id: gId, uid }) });
      const datos = await editarEmpresaMaster(
        masterReq(`/api/master/empresas/${gId}`, { method: "PATCH", body: { datos: { nombre: `${MARCA} Gamma SAS`, nit: "900123", email: "contacto@gamma.test", direccion: "Calle 1" } } }),
        param(gId),
      );
      const ficha = await (await fichaMaster(masterReq(`/api/master/empresas/${gId}`), param(gId))).json();
      ok(datos.status === 200 && ficha.empresa.nombre === `${MARCA} Gamma SAS` && ficha.empresa.nit === "900123" && ficha.empresa.direccion === "Calle 1", "master edita los datos de la empresa");
      const malCorreo = await editarEmpresaMaster(masterReq(`/api/master/empresas/${gId}`, { method: "PATCH", body: { datos: { email: "no-es-correo" } } }), param(gId));
      ok(malCorreo.status === 400, "rechaza un correo inválido");
      const nuevoU = await altaUsuarioMaster(masterReq(`/api/master/empresas/${gId}/usuarios`, { method: "POST", body: { name: "Ana", username: `${MARCA}-ana`, role: "admin" } }), param(gId));
      const nu = await nuevoU.json();
      ok(nuevoU.status === 200 && typeof nu.clave === "string" && (await verificarAcceso(`${MARCA}-ana`, nu.clave)).ok, "master añade un usuario y su clave generada funciona");
      const anaId = (await prisma.adminUser.findUnique({ where: { username: `${MARCA}-ana` } }))!.id;
      const nuevaClave = await (await editarUsuarioMaster(masterReq("/x", { method: "PATCH", body: { clave: "generar" } }), pu(anaId))).json();
      ok(!(await verificarAcceso(`${MARCA}-ana`, nu.clave)).ok && (await verificarAcceso(`${MARCA}-ana`, nuevaClave.clave)).ok, "nueva contraseña: la vieja deja de servir y la nueva entra");
      const unico = await editarUsuarioMaster(masterReq("/x", { method: "PATCH", body: { role: "admin" } }), pu(gamma!.id));
      ok(unico.status === 400, "no deja a la empresa sin propietario activo");
      const ajeno = await editarUsuarioMaster(masterReq("/x", { method: "PATCH", body: { name: "X" } }), { params: Promise.resolve({ id: alfa.empresa.id, uid: anaId }) });
      ok(ajeno.status === 404, "no toca usuarios a través de otra empresa");
      const sinMaster = await editarUsuarioMaster(await peticion(alfa.sesion, "/x", { method: "PATCH", body: { clave: "generar" } }), pu(anaId));
      ok(sinMaster.status === 401, "sin sesión de master no se cambian contraseñas");
      const borra = await borrarUsuarioMaster(masterReq("/x", { method: "DELETE" }), pu(anaId));
      ok(borra.status === 200 && !(await prisma.adminUser.findUnique({ where: { id: anaId } })), "master borra un usuario");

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
