import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Facturas de todas las empresas. ?estado=pendiente|pagada|anulada */
export async function GET(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const estado = req.nextUrl.searchParams.get("estado") ?? "";
  const facturas = await prisma.factura.findMany({
    where: estado ? { estado } : {},
    orderBy: [{ periodo: "desc" }, { numero: "desc" }],
    take: 500,
    include: { empresa: { select: { nombre: true } } },
  });
  return NextResponse.json({ facturas });
}
