import { NextRequest, NextResponse } from "next/server";
import { sesionActual } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { planDeEmpresa } from "@/lib/funciones-plan";

export const runtime = "nodejs";

/** Plan de la empresa de quien mira: nombre, cupo de agentes y funciones. */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  const plan = await planDeEmpresa(sesion.empresaId);
  const agentes = await prisma.app.count({ where: { empresaId: sesion.empresaId } });
  return NextResponse.json({ ...plan, agentes });
}
