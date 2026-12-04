import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { asegurarPlataforma } from "@/lib/empresas";
import { datosDePlan } from "./validar";

export const runtime = "nodejs";

/** Planes, con cuántas empresas tiene cada uno. */
export async function GET(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  await asegurarPlataforma();
  const planes = await prisma.plan.findMany({
    orderBy: { orden: "asc" },
    include: { _count: { select: { suscripciones: true } } },
  });
  return NextResponse.json({ planes });
}

/** Crear plan. */
export async function POST(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const b = await req.json().catch(() => null);
  const r = datosDePlan(b, true);
  if ("error" in r) return new NextResponse(r.error, { status: 400 });
  const codigo = String(b.codigo ?? "").trim().toLowerCase();
  if (!/^[a-z0-9-]{2,30}$/.test(codigo)) {
    return new NextResponse("El código debe tener 2-30 letras minúsculas, números o guiones", { status: 400 });
  }
  if (await prisma.plan.findUnique({ where: { codigo } })) {
    return new NextResponse("Ya hay un plan con ese código", { status: 409 });
  }
  const orden = (await prisma.plan.count()) + 1;
  const plan = await prisma.plan.create({ data: { ...r.data, codigo, orden } as never });
  return NextResponse.json(plan);
}
