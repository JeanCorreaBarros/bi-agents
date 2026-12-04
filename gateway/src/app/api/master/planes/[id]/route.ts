import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { datosDePlan } from "../validar";

export const runtime = "nodejs";

/** Editar un plan. Los cambios de precio valen para las próximas facturas. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;
  const r = datosDePlan(await req.json().catch(() => null));
  if ("error" in r) return new NextResponse(r.error, { status: 400 });
  const { count } = await prisma.plan.updateMany({ where: { id }, data: r.data });
  if (!count) return new NextResponse("Plan no encontrado", { status: 404 });
  return NextResponse.json({ ok: true });
}
