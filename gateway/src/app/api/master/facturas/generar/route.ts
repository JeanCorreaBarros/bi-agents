import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { generarFacturas } from "@/lib/empresas";

export const runtime = "nodejs";

/**
 * Genera las facturas de un mes ("2026-11"); sin mes, el anterior.
 * Se puede pulsar varias veces: nunca duplica una factura.
 */
export async function POST(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const b = await req.json().catch(() => ({}));
  let periodo: Date | undefined;
  if (b?.periodo) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(b.periodo));
    if (!m) return new NextResponse("Periodo inválido (AAAA-MM)", { status: 400 });
    periodo = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
    if (periodo > new Date()) return new NextResponse("Ese mes aún no ha empezado", { status: 400 });
  }
  return NextResponse.json(await generarFacturas(periodo));
}
