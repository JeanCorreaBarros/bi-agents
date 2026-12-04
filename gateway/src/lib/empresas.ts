/**
 * Multiempresa: empresas (tenants), planes, suscripciones y consumo.
 *
 * La frontera de aislamiento es `empresaId`, que llevan los usuarios y los
 * agentes. Todo lo demás (conversaciones, claves, herramientas, consumo,
 * auditoría…) cuelga de un agente, así que hereda su empresa. Las rutas del
 * panel SIEMPRE filtran por la empresa de la sesión (ver propiedad.ts).
 *
 * La empresa "principal" es la del dueño de la plataforma: recibe los datos
 * que existían antes de la multiempresa y guarda los ajustes de plataforma.
 */

import { prisma } from "./db";
import { findModel } from "./models";
import { hashPassword } from "./admin-auth";

export const EMPRESA_PRINCIPAL = "principal";

/** Días de prueba gratis con los que nace una empresa registrada. */
export const DIAS_DE_PRUEBA = 14;

/** Planes iniciales. Precios y límites se cambian desde /master. */
// Los mismos que se ofrecen en la web (Inicial, Equipo, Empresa) más la
// prueba gratis, que deja probarlo todo con pocos agentes. Solo se crean en
// una base vacía; después se editan en /master → Planes.
const EQUIPO = "herramientas,mcp,proactividad,consultas,usuarios,escritorio";
const PLANES_INICIALES = [
  { codigo: "prueba", nombre: "Prueba", precioMensual: 0, maxAgentes: 2, maxMensajesMes: 1000, funciones: "*", orden: 0 },
  { codigo: "inicial", nombre: "Inicial", precioMensual: 49, maxAgentes: 1, maxMensajesMes: 5000, funciones: "", orden: 1 },
  { codigo: "equipo", nombre: "Equipo", precioMensual: 149, maxAgentes: 5, maxMensajesMes: 30000, funciones: EQUIPO, orden: 2 },
  { codigo: "empresa", nombre: "Empresa", precioMensual: 399, maxAgentes: 0, maxMensajesMes: 0, funciones: "*", orden: 3 },
];

let preparada: Promise<void> | null = null;

/**
 * Deja la base lista para la multiempresa. Idempotente y barata a partir de
 * la segunda llamada (se memoriza). Se llama al entrar, registrarse y abrir
 * /master, así un despliegue sobre una base antigua se migra solo:
 *  - crea la empresa principal,
 *  - le pasa los ajustes de antes (fila "singleton") y los agentes y
 *    usuarios sin empresa,
 *  - crea los planes iniciales si no hay ninguno.
 */
export function asegurarPlataforma(): Promise<void> {
  if (!preparada) {
    preparada = preparar().catch((e) => {
      preparada = null; // que el siguiente intento lo vuelva a probar
      throw e;
    });
  }
  return preparada;
}

async function preparar() {
  const viejos = await prisma.adminSettings.findUnique({ where: { id: "singleton" } });

  await prisma.empresa.upsert({
    where: { id: EMPRESA_PRINCIPAL },
    update: {},
    create: {
      id: EMPRESA_PRINCIPAL,
      nombre: viejos?.empresaNombre?.trim() || "Mi empresa",
      principal: true,
    },
  });

  // Ajustes de antes → ajustes de la empresa principal.
  if (viejos) {
    const yaHay = await prisma.adminSettings.findUnique({ where: { id: EMPRESA_PRINCIPAL } });
    if (yaHay) await prisma.adminSettings.delete({ where: { id: "singleton" } });
    else await prisma.adminSettings.update({ where: { id: "singleton" }, data: { id: EMPRESA_PRINCIPAL } });
  }

  await prisma.app.updateMany({ where: { empresaId: null }, data: { empresaId: EMPRESA_PRINCIPAL } });
  await prisma.adminUser.updateMany({ where: { empresaId: null }, data: { empresaId: EMPRESA_PRINCIPAL } });

  if ((await prisma.plan.count()) === 0) {
    await prisma.plan.createMany({ data: PLANES_INICIALES });
  }

  // La principal no paga: plan sin límites y sin facturas (ver generarFacturas).
  const tieneSus = await prisma.suscripcion.findUnique({ where: { empresaId: EMPRESA_PRINCIPAL } });
  if (!tieneSus) {
    const plan =
      (await prisma.plan.findUnique({ where: { codigo: "empresa" } })) ??
      (await prisma.plan.findFirst({ orderBy: { orden: "desc" } }));
    if (plan) {
      await prisma.suscripcion.create({
        data: { empresaId: EMPRESA_PRINCIPAL, planId: plan.id, estado: "activa" },
      });
    }
  }
}

/** Crea una empresa nueva con su propietario, ajustes y prueba gratis. */
export type AltaEmpresa = {
  empresa: string;
  nombre: string;
  username: string;
  email?: string | null;
  password: string;
};

/**
 * Valida los datos para dar de alta una empresa con su propietario.
 * El usuario se normaliza a minúsculas (es único en toda la plataforma).
 */
export function validarAltaEmpresa(b: unknown): { data: AltaEmpresa } | { error: string } {
  const o = (b ?? {}) as Record<string, unknown>;
  const empresa = String(o.empresa ?? "").trim();
  const nombre = String(o.nombre ?? o.name ?? "").trim();
  const username = String(o.username ?? "").trim().toLowerCase();
  const email = String(o.email ?? "").trim();
  const password = String(o.password ?? "");
  if (!empresa || empresa.length > 120) return { error: "Escribe el nombre de la empresa" };
  if (!nombre || nombre.length > 80) return { error: "Escribe el nombre del propietario" };
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return { error: "El usuario debe tener entre 3 y 32 caracteres: letras, números, punto, guion o guion bajo" };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "El correo no es válido" };
  if (password.length < 8 || password.length > 200) return { error: "La contraseña debe tener al menos 8 caracteres" };
  return { data: { empresa, nombre, username, email: email || null, password } };
}

/**
 * Da de alta una empresa (tenant) con sus ajustes, su suscripción y su
 * propietario. Sin plan, o con el plan "prueba", empieza en prueba gratis de
 * DIAS_DE_PRUEBA días; con otro plan queda directamente activa.
 */
export async function crearEmpresa(datos: AltaEmpresa & { planId?: string | null }) {
  await asegurarPlataforma();
  const elegido = datos.planId ? await prisma.plan.findUnique({ where: { id: datos.planId } }) : null;
  if (datos.planId && !elegido) throw new Error("Ese plan no existe");
  const plan =
    elegido ??
    (await prisma.plan.findUnique({ where: { codigo: "prueba" } })) ??
    (await prisma.plan.findFirst({ where: { activo: true }, orderBy: { orden: "asc" } }));
  if (!plan) throw new Error("No hay ningún plan activo para dar de alta la empresa");

  const enPrueba = plan.codigo === "prueba";
  const hasta = enPrueba ? new Date(Date.now() + DIAS_DE_PRUEBA * 24 * 60 * 60 * 1000) : null;

  return prisma.$transaction(async (tx) => {
    const empresa = await tx.empresa.create({ data: { nombre: datos.empresa } });
    await tx.adminSettings.create({
      data: { id: empresa.id, empresaNombre: datos.empresa, empresaEmail: datos.email || null },
    });
    await tx.suscripcion.create({
      data: { empresaId: empresa.id, planId: plan.id, estado: enPrueba ? "prueba" : "activa", pruebaHasta: hasta },
    });
    const owner = await tx.adminUser.create({
      data: {
        username: datos.username,
        name: datos.nombre,
        email: datos.email || null,
        passwordHash: hashPassword(datos.password),
        role: "owner",
        active: true,
        empresaId: empresa.id,
      },
      select: { id: true, username: true },
    });
    return { empresa, owner };
  });
}

/** ¿Puede trabajar esta empresa? (no suspendida) */
export async function empresaActiva(empresaId: string | null | undefined): Promise<boolean> {
  if (!empresaId) return false;
  const e = await prisma.empresa.findUnique({ where: { id: empresaId }, select: { estado: true } });
  return e?.estado === "activa";
}

/**
 * ¿Cabe otro agente en el plan? Devuelve null si sí, o el mensaje de por qué no.
 */
export async function motivoSinCupoDeAgentes(empresaId: string): Promise<string | null> {
  const sus = await prisma.suscripcion.findUnique({
    where: { empresaId },
    include: { plan: true },
  });
  const max = sus?.plan.maxAgentes ?? 0;
  if (!max) return null;
  const n = await prisma.app.count({ where: { empresaId } });
  return n >= max
    ? `Tu plan ${sus!.plan.nombre} permite ${max} agentes. Mejora el plan para crear más.`
    : null;
}

/* ---------- consumo ---------- */

export function inicioDeMes(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export type Consumo = { mensajes: number; tokens: number; costo: number };

/**
 * Consumo de IA por empresa en [desde, hasta). El coste es ESTIMADO con el
 * catálogo de precios (models.ts); los modelos fuera del catálogo cuentan 0.
 */
export async function consumoPorEmpresa(
  desde: Date,
  hasta: Date,
  empresaId?: string,
): Promise<Map<string, Consumo>> {
  const grupos = await prisma.usageLog.groupBy({
    by: ["appId"],
    where: {
      createdAt: { gte: desde, lt: hasta },
      ...(empresaId ? { app: { empresaId } } : {}),
    },
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
  });
  const apps = await prisma.app.findMany({
    where: { id: { in: grupos.map((g) => g.appId) } },
    select: { id: true, empresaId: true, provider: true, model: true },
  });
  const porId = new Map(apps.map((a) => [a.id, a]));

  const salida = new Map<string, Consumo>();
  for (const g of grupos) {
    const app = porId.get(g.appId);
    if (!app?.empresaId) continue;
    const m = findModel(app.provider, app.model);
    const entrada = g._sum.inputTokens ?? 0;
    const sal = g._sum.outputTokens ?? 0;
    const costo = m ? (entrada * m.inPrice + sal * m.outPrice) / 1_000_000 : 0;
    const prev = salida.get(app.empresaId) ?? { mensajes: 0, tokens: 0, costo: 0 };
    salida.set(app.empresaId, {
      mensajes: prev.mensajes + g._count._all,
      tokens: prev.tokens + (g._sum.totalTokens ?? 0),
      costo: prev.costo + costo,
    });
  }
  return salida;
}

/* ---------- facturación ---------- */

function redondear(n: number) {
  return Math.round(n * 100) / 100;
}

/**
 * Genera las facturas del mes indicado (por defecto, el mes anterior) para
 * todas las empresas con suscripción pagada. Idempotente: una empresa nunca
 * tiene dos facturas del mismo periodo. No factura a la empresa principal,
 * a las que siguen en prueba ni a las canceladas.
 */
export async function generarFacturas(periodo?: Date) {
  await asegurarPlataforma();
  const desde = periodo ? inicioDeMes(periodo) : inicioDeMes(new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)));
  const hasta = new Date(Date.UTC(desde.getUTCFullYear(), desde.getUTCMonth() + 1, 1));

  const subs = await prisma.suscripcion.findMany({
    where: { estado: { in: ["activa", "vencida"] }, empresa: { principal: false } },
    include: { plan: true, empresa: { select: { id: true, createdAt: true } } },
  });
  const consumo = await consumoPorEmpresa(desde, hasta);

  let creadas = 0;
  for (const s of subs) {
    if (s.empresa.createdAt >= hasta) continue; // aún no existía
    const existe = await prisma.factura.findUnique({
      where: { empresaId_periodo: { empresaId: s.empresaId, periodo: desde } },
    });
    if (existe) continue;

    const c = consumo.get(s.empresaId) ?? { mensajes: 0, tokens: 0, costo: 0 };
    const montoPlan = redondear(s.plan.precioMensual);
    const montoConsumo = redondear(s.plan.recargoConsumo > 0 ? c.costo * s.plan.recargoConsumo : 0);

    // Correlativo por año: BIA-2026-000001
    const anio = desde.getUTCFullYear();
    const n = (await prisma.factura.count({ where: { numero: { startsWith: `BIA-${anio}-` } } })) + 1;

    await prisma.factura.create({
      data: {
        numero: `BIA-${anio}-${String(n).padStart(6, "0")}`,
        empresaId: s.empresaId,
        periodo: desde,
        planNombre: s.plan.nombre,
        moneda: s.plan.moneda,
        montoPlan,
        montoConsumo,
        total: redondear(montoPlan + montoConsumo),
        mensajes: c.mensajes,
        tokens: c.tokens,
      },
    });
    creadas++;
  }
  return { periodo: desde, creadas };
}
