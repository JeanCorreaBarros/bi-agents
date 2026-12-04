import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion, filtroDeAgentes } from "@/lib/propiedad";
import { prisma } from "@/lib/db";
import { leerConsultables } from "@/lib/consultas";
import { bloqueoDePlan } from "@/lib/funciones-plan";

export const runtime = "nodejs";

/**
 * A qué compañeros puede consultar un agente.
 *
 * Los candidatos son los agentes que quien mira puede ver, de su misma
 * empresa (nunca de otra) y distintos del propio. Así un administrador no
 * puede conectar su agente con uno ajeno que ni siquiera ve en el panel.
 */
async function candidatos(req: NextRequest, id: string, escritura: boolean) {
  const s = await agenteDeLaSesion(req, id, { escritura });
  if (s instanceof NextResponse) return s;
  const lista = await prisma.app.findMany({
    where: { ...filtroDeAgentes(s), id: { not: id } },
    select: { id: true, name: true, rol: true, persona: true, accentColor: true, active: true },
    orderBy: { createdAt: "asc" },
  });
  return lista;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lista = await candidatos(req, id, false);
  if (lista instanceof NextResponse) return lista;
  const app = await prisma.app.findUnique({ where: { id }, select: { consultables: true } });
  const validos = new Set(lista.map((a) => a.id));
  return NextResponse.json({
    candidatos: lista,
    elegidos: leerConsultables(app?.consultables).filter((x) => validos.has(x)),
  });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lista = await candidatos(req, id, true);
  if (lista instanceof NextResponse) return lista;

  const b = await req.json().catch(() => null);
  if (!Array.isArray(b?.ids)) return new NextResponse("Falta la lista de agentes", { status: 400 });

  if (b.ids.length) {
    const app = await prisma.app.findUnique({ where: { id }, select: { empresaId: true } });
    const sinPlan = await bloqueoDePlan(app?.empresaId, "consultas");
    if (sinPlan) return new NextResponse(sinPlan, { status: 402 });
  }

  const validos = new Set(lista.map((a) => a.id));
  const ids: string[] = [
    ...new Set<string>((b.ids as unknown[]).filter((x): x is string => typeof x === "string")),
  ];
  const ajenos = ids.filter((x) => !validos.has(x));
  if (ajenos.length) return new NextResponse("Hay agentes que no son de tu empresa", { status: 400 });

  await prisma.app.update({ where: { id }, data: { consultables: ids.join(",") } });
  return NextResponse.json({ ok: true, elegidos: ids });
}
