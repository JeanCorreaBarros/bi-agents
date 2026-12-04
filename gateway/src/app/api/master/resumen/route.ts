import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { asegurarPlataforma, consumoPorEmpresa, inicioDeMes } from "@/lib/empresas";

export const runtime = "nodejs";

/**
 * Todo lo que /master enseña de un vistazo: cifras globales y una fila por
 * empresa. Solo agregados: el contenido de las conversaciones no sale de aquí.
 */
export async function GET(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  await asegurarPlataforma();

  const ahora = new Date();
  const mes = inicioDeMes(ahora);
  const sigMes = new Date(Date.UTC(mes.getUTCFullYear(), mes.getUTCMonth() + 1, 1));
  const anio = new Date(Date.UTC(ahora.getUTCFullYear(), 0, 1));

  const [empresas, consumo, agentes, ultimos, facturas] = await Promise.all([
    prisma.empresa.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        suscripcion: { include: { plan: true } },
        usuarios: {
          select: { name: true, username: true, email: true, role: true, active: true, lastLogin: true },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    consumoPorEmpresa(mes, sigMes),
    prisma.app.groupBy({ by: ["empresaId", "active"], _count: { _all: true } }),
    prisma.adminUser.groupBy({ by: ["empresaId"], _max: { lastLogin: true } }),
    prisma.factura.groupBy({ by: ["empresaId", "estado"], _sum: { total: true }, _count: { _all: true } }),
  ]);

  const agentesDe = (id: string) => {
    const filas = agentes.filter((a) => a.empresaId === id);
    const total = filas.reduce((s, f) => s + f._count._all, 0);
    const activos = filas.filter((f) => f.active).reduce((s, f) => s + f._count._all, 0);
    return { total, activos };
  };
  const facturasDe = (id: string, estado: string) =>
    facturas.find((f) => f.empresaId === id && f.estado === estado);

  const filas = empresas.map((e) => {
    const c = consumo.get(e.id) ?? { mensajes: 0, tokens: 0, costo: 0 };
    const owner = e.usuarios.find((u) => u.role === "owner") ?? e.usuarios[0];
    const pend = facturasDe(e.id, "pendiente");
    return {
      id: e.id,
      nombre: e.nombre,
      estado: e.estado,
      principal: e.principal,
      creada: e.createdAt,
      plan: e.suscripcion
        ? {
            id: e.suscripcion.plan.id,
            nombre: e.suscripcion.plan.nombre,
            precio: e.suscripcion.plan.precioMensual,
            moneda: e.suscripcion.plan.moneda,
            maxAgentes: e.suscripcion.plan.maxAgentes,
            maxMensajesMes: e.suscripcion.plan.maxMensajesMes,
          }
        : null,
      suscripcion: e.suscripcion?.estado ?? "sin plan",
      pruebaHasta: e.suscripcion?.pruebaHasta ?? null,
      propietario: owner ? { nombre: owner.name, usuario: owner.username, email: owner.email } : null,
      usuarios: e.usuarios.length,
      agentes: agentesDe(e.id),
      mes: c,
      ultimoAcceso: ultimos.find((u) => u.empresaId === e.id)?._max.lastLogin ?? null,
      facturado: facturasDe(e.id, "pagada")?._sum.total ?? 0,
      pendiente: pend?._sum.total ?? 0,
      facturasPendientes: pend?._count._all ?? 0,
    };
  });

  const clientes = filas.filter((f) => !f.principal);
  const pagadasAnio = await prisma.factura.aggregate({
    where: { estado: "pagada", pagadaEn: { gte: anio } },
    _sum: { total: true },
  });
  const hace30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  // Altas por mes, últimos 6 meses (para la tendencia).
  const altas = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - (5 - i), 1));
    const h = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    return {
      mes: d.toISOString().slice(0, 7),
      empresas: clientes.filter((c) => c.creada >= d && c.creada < h).length,
    };
  });

  const resumen = {
    empresas: clientes.length,
    activas: clientes.filter((c) => c.estado === "activa").length,
    suspendidas: clientes.filter((c) => c.estado !== "activa").length,
    enPrueba: clientes.filter((c) => c.suscripcion === "prueba").length,
    nuevas30d: clientes.filter((c) => c.creada >= hace30).length,
    agentes: filas.reduce((s, f) => s + f.agentes.total, 0),
    agentesActivos: filas.reduce((s, f) => s + f.agentes.activos, 0),
    mensajesMes: filas.reduce((s, f) => s + f.mes.mensajes, 0),
    tokensMes: filas.reduce((s, f) => s + f.mes.tokens, 0),
    costoMes: filas.reduce((s, f) => s + f.mes.costo, 0),
    // Ingreso mensual recurrente: planes de pago con suscripción activa.
    mrr: clientes
      .filter((c) => c.suscripcion === "activa" && c.estado === "activa")
      .reduce((s, c) => s + (c.plan?.precio ?? 0), 0),
    pendienteCobro: clientes.reduce((s, c) => s + c.pendiente, 0),
    facturasPendientes: clientes.reduce((s, c) => s + c.facturasPendientes, 0),
    cobradoAnio: pagadasAnio._sum.total ?? 0,
    altas,
  };

  return NextResponse.json({ resumen, empresas: filas });
}
