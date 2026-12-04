import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { consumoPorEmpresa } from "@/lib/empresas";
import { EMAIL_RE } from "@/lib/master-usuarios";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Ficha de una empresa: usuarios, agentes, facturas y consumo de 6 meses. */
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const e = await prisma.empresa.findUnique({
    where: { id },
    include: {
      suscripcion: { include: { plan: true } },
      usuarios: {
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, username: true, email: true, role: true, active: true, lastLogin: true, createdAt: true },
      },
      apps: {
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, slug: true, provider: true, model: true, active: true, createdAt: true },
      },
      facturas: { orderBy: { periodo: "desc" }, take: 24 },
    },
  });
  if (!e) return new NextResponse("Empresa no encontrada", { status: 404 });
  const ajustes = await prisma.adminSettings.findUnique({ where: { id } });

  const ahora = new Date();
  const meses = await Promise.all(
    Array.from({ length: 6 }, async (_, i) => {
      const d = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - (5 - i), 1));
      const h = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
      const c = (await consumoPorEmpresa(d, h, id)).get(id) ?? { mensajes: 0, tokens: 0, costo: 0 };
      return { mes: d.toISOString().slice(0, 7), ...c };
    }),
  );

  const mesActual = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1));
  const usoAgentes = await prisma.usageLog.groupBy({
    by: ["appId"],
    where: { app: { empresaId: id }, createdAt: { gte: mesActual } },
    _count: { _all: true },
  });

  return NextResponse.json({
    empresa: {
      id: e.id,
      nombre: e.nombre,
      estado: e.estado,
      principal: e.principal,
      creada: e.createdAt,
      nit: ajustes?.empresaNit ?? "",
      email: ajustes?.empresaEmail ?? "",
      telefono: ajustes?.empresaTelefono ?? "",
      web: ajustes?.empresaWeb ?? "",
      direccion: ajustes?.empresaDireccion ?? "",
    },
    suscripcion: e.suscripcion
      ? {
          estado: e.suscripcion.estado,
          inicio: e.suscripcion.inicio,
          pruebaHasta: e.suscripcion.pruebaHasta,
          plan: e.suscripcion.plan,
        }
      : null,
    usuarios: e.usuarios,
    agentes: e.apps.map((a) => ({
      ...a,
      mensajesMes: usoAgentes.find((u) => u.appId === a.id)?._count._all ?? 0,
    })),
    facturas: e.facturas,
    meses,
  });
}

/**
 * Cambiar estado de la empresa, su plan o el estado de su suscripción.
 * La empresa principal (la tuya) no se puede suspender: te dejaría fuera.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const e = await prisma.empresa.findUnique({ where: { id }, include: { suscripcion: true } });
  if (!e) return new NextResponse("Empresa no encontrada", { status: 404 });

  // Datos de la empresa: nombre (el de la plataforma y el de sus ajustes) y contacto.
  if (b.datos && typeof b.datos === "object") {
    const d = b.datos as Record<string, unknown>;
    const txt = (k: string, max: number) => (d[k] === undefined ? undefined : String(d[k] ?? "").trim().slice(0, max));
    const nombre = txt("nombre", 120);
    const email = txt("email", 160);
    if (nombre !== undefined && !nombre) return new NextResponse("Escribe el nombre de la empresa", { status: 400 });
    if (email && !EMAIL_RE.test(email)) return new NextResponse("El correo no es válido", { status: 400 });
    const ajustes = {
      ...(nombre !== undefined && { empresaNombre: nombre }),
      ...(email !== undefined && { empresaEmail: email || null }),
      ...(txt("nit", 40) !== undefined && { empresaNit: txt("nit", 40) || null }),
      ...(txt("telefono", 40) !== undefined && { empresaTelefono: txt("telefono", 40) || null }),
      ...(txt("direccion", 200) !== undefined && { empresaDireccion: txt("direccion", 200) || null }),
      ...(txt("web", 200) !== undefined && { empresaWeb: txt("web", 200) || null }),
    };
    if (nombre !== undefined) await prisma.empresa.update({ where: { id }, data: { nombre } });
    await prisma.adminSettings.upsert({ where: { id }, update: ajustes, create: { id, ...ajustes } });
  }

  if (b.estado !== undefined) {
    if (!["activa", "suspendida"].includes(b.estado)) {
      return new NextResponse("Estado inválido", { status: 400 });
    }
    if (e.principal && b.estado !== "activa") {
      return new NextResponse("La empresa principal no se puede suspender", { status: 400 });
    }
    await prisma.empresa.update({ where: { id }, data: { estado: b.estado } });
  }

  if (b.planId !== undefined || b.suscripcion !== undefined) {
    if (b.suscripcion !== undefined && !["prueba", "activa", "vencida", "cancelada"].includes(b.suscripcion)) {
      return new NextResponse("Estado de suscripción inválido", { status: 400 });
    }
    if (b.planId !== undefined) {
      const plan = await prisma.plan.findUnique({ where: { id: String(b.planId) } });
      if (!plan) return new NextResponse("Plan no encontrado", { status: 400 });
    }
    const data = {
      ...(b.planId !== undefined && { planId: String(b.planId) }),
      ...(b.suscripcion !== undefined && { estado: b.suscripcion }),
    };
    if (e.suscripcion) {
      await prisma.suscripcion.update({ where: { empresaId: id }, data });
    } else if (b.planId) {
      await prisma.suscripcion.create({
        data: { empresaId: id, planId: String(b.planId), estado: b.suscripcion ?? "activa" },
      });
    }
  }

  return NextResponse.json({ ok: true });
}
