import crypto from "node:crypto";
import { prisma } from "./db";
import { hashPassword } from "./admin-auth";
import { crearEmpresa } from "./empresas";

/**
 * Empresa de demostración: para enseñar la plataforma a clientes.
 *
 * Es una empresa más (con su propietario, su plan y sus agentes), aislada de
 * las demás y sin ningún poder sobre la plataforma: el superadministrador
 * sigue siendo solo /master. Lleva el plan "Empresa" (todo incluido) y cinco
 * agentes, uno por rostro, que pueden consultarse entre sí.
 *
 * Se puede llamar las veces que haga falta: si ya existe, la reactiva, le pone
 * una contraseña nueva y repone los agentes que falten (no toca los que haya).
 */

export const EMPRESA_DEMO = "Bi-Agents Demo";
export const USUARIO_DEMO = "empresa.demo";

const AGENTES = [
  {
    persona: "valeria",
    name: "Valeria",
    rol: "Auxiliar contable",
    accentColor: "#ec4899",
    systemPrompt:
      "Eres Valeria, auxiliar contable de la empresa. Llevas facturación, pagos recibidos y cartera. Responde en español, breve y con cifras claras. Si necesitas datos de ventas, inventario, logística o cobranza, consulta al compañero que corresponda.",
  },
  {
    persona: "gael",
    name: "Gael",
    rol: "Asesor comercial",
    accentColor: "#22c55e",
    systemPrompt:
      "Eres Gael, asesor comercial. Conoces las ventas, los clientes y su historial de compras. Responde en español, cercano y orientado a cerrar ventas. Si necesitas saber el stock o las fechas de despacho, consulta a tus compañeros.",
  },
  {
    persona: "sofia",
    name: "Sofía",
    rol: "Coordinadora de logística",
    accentColor: "#8b5cf6",
    systemPrompt:
      "Eres Sofía, coordinadora de logística. Organizas despachos, rutas y entregas. Responde en español, con horarios y pasos concretos. Si necesitas saber si un pedido está pagado o hay stock, consulta a tus compañeros.",
  },
  {
    persona: "shawn",
    name: "Shawn",
    rol: "Jefe de inventario",
    accentColor: "#f59e0b",
    systemPrompt:
      "Eres Shawn, jefe de inventario. Controlas el stock, las entradas y lo que hay que reponer. Responde en español, preciso y con cantidades. Si necesitas el ritmo de ventas o los pedidos en camino, consulta a tus compañeros.",
  },
  {
    persona: "camila",
    name: "Camila",
    rol: "Gestora de cobranza",
    accentColor: "#3b82f6",
    systemPrompt:
      "Eres Camila, gestora de cobranza. Sigues los pagos pendientes y ayudas a cobrar con amabilidad. Responde en español, con prioridades claras. Si necesitas facturas o el historial de un cliente, consulta a tus compañeros.",
  },
];

/** Contraseña aleatoria fácil de dictar: sin caracteres que se confundan. */
export function claveAleatoria(largo = 14): string {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(largo);
  let s = "";
  for (let i = 0; i < largo; i++) s += abc[bytes[i] % abc.length];
  return `${s.slice(0, 5)}-${s.slice(5, 10)}-${s.slice(10)}`;
}

/** El slug es único en toda la plataforma: si "demo-valeria" está ocupado por otra empresa, prueba otro. */
async function slugLibre(base: string): Promise<string> {
  for (let n = 0; n < 50; n++) {
    const slug = n === 0 ? base : `${base}-${n + 1}`;
    if (!(await prisma.app.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${crypto.randomBytes(3).toString("hex")}`;
}

export type ResultadoDemo = {
  empresaId: string;
  empresa: string;
  usuario: string;
  clave: string;
  creada: boolean;
  agentesNuevos: number;
};

export async function prepararEmpresaDemo(clave = claveAleatoria()): Promise<ResultadoDemo> {
  if (clave.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres");

  const planEmpresa = await prisma.plan.findUnique({ where: { codigo: "empresa" } });
  const existente = await prisma.adminUser.findUnique({
    where: { username: USUARIO_DEMO },
    select: { id: true, empresaId: true, empresa: { select: { principal: true } } },
  });
  if (existente?.empresa?.principal) {
    // Nunca convertir la empresa del dueño de la plataforma en la demo.
    throw new Error(`El usuario "${USUARIO_DEMO}" pertenece a la empresa principal. Renómbralo antes de crear la demo.`);
  }

  let empresaId: string;
  let ownerId: string;
  let creada = false;

  if (existente?.empresaId) {
    empresaId = existente.empresaId;
    ownerId = existente.id;
    await prisma.adminUser.update({
      where: { id: ownerId },
      data: { passwordHash: hashPassword(clave), active: true, role: "owner" },
    });
    await prisma.empresa.update({ where: { id: empresaId }, data: { estado: "activa" } });
    if (planEmpresa) {
      await prisma.suscripcion.updateMany({
        where: { empresaId },
        data: { planId: planEmpresa.id, estado: "activa", pruebaHasta: null },
      });
    }
  } else {
    if (existente) await prisma.adminUser.delete({ where: { id: existente.id } }); // usuario suelto sin empresa
    const r = await crearEmpresa({
      empresa: EMPRESA_DEMO,
      nombre: "Equipo demo",
      username: USUARIO_DEMO,
      email: null,
      password: clave,
      planId: planEmpresa?.id ?? null,
    });
    empresaId = r.empresa.id;
    ownerId = r.owner.id;
    creada = true;
  }

  // Agentes: uno por rostro. Solo se crean los que falten.
  const actuales = await prisma.app.findMany({ where: { empresaId }, select: { id: true, persona: true } });
  let agentesNuevos = 0;
  for (const a of AGENTES) {
    if (actuales.some((x) => x.persona === a.persona)) continue;
    await prisma.app.create({
      data: {
        ...a,
        slug: await slugLibre(`demo-${a.persona}`),
        provider: "openai",
        model: "gpt-4o-mini",
        appToken: "app_" + crypto.randomBytes(20).toString("hex"),
        ownerId,
        empresaId,
        allowVoice: true,
      },
    });
    agentesNuevos++;
  }

  // Todos pueden consultarse entre sí.
  const todos = await prisma.app.findMany({
    where: { empresaId, persona: { in: AGENTES.map((a) => a.persona) } },
    select: { id: true },
  });
  for (const a of todos) {
    await prisma.app.update({
      where: { id: a.id },
      data: { consultables: todos.filter((b) => b.id !== a.id).map((b) => b.id).join(",") },
    });
  }

  const empresa = await prisma.empresa.findUniqueOrThrow({ where: { id: empresaId }, select: { nombre: true } });
  return { empresaId, empresa: empresa.nombre, usuario: USUARIO_DEMO, clave, creada, agentesNuevos };
}
