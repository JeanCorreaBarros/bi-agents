import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Marcar una factura como pagada, pendiente o anulada. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;
  const b = await req.json().catch(() => null);
  const estado = String(b?.estado ?? "");
  if (!["pendiente", "pagada", "anulada"].includes(estado)) {
    return new NextResponse("Estado inválido", { status: 400 });
  }
  const { count } = await prisma.factura.updateMany({
    where: { id },
    data: {
      estado,
      pagadaEn: estado === "pagada" ? new Date() : null,
      ...(typeof b?.notas === "string" && { notas: b.notas.trim() || null }),
    },
  });
  if (!count) return new NextResponse("Factura no encontrada", { status: 404 });
  return NextResponse.json({ ok: true });
}
