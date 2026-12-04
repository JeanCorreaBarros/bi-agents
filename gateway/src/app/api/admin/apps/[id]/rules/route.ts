import { bloqueoDePlan } from "@/lib/funciones-plan";
import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

// POST: crea o actualiza (por tipo de evento) una regla de proactividad.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const sinPlan = await bloqueoDePlan(s.empresaId, "proactividad");
  if (sinPlan) return new NextResponse(sinPlan, { status: 402 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const eventType = String(b.eventType ?? "").trim();
  const instruction = String(b.instruction ?? "").trim();

  if (!eventType || !instruction) {
    return new NextResponse("Faltan campos (eventType, instruction)", {
      status: 400,
    });
  }

  await prisma.proactiveRule.upsert({
    where: { appId_eventType: { appId: id, eventType } },
    update: { instruction, enabled: b.enabled !== false },
    create: { appId: id, eventType, instruction, enabled: b.enabled !== false },
  });

  return NextResponse.json({ ok: true });
}

// DELETE: quita una regla. Query: ?eventType=muro_cruza_tuberia
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const eventType = req.nextUrl.searchParams.get("eventType") ?? "";
  if (!eventType) return new NextResponse("Falta 'eventType'", { status: 400 });

  await prisma.proactiveRule
    .delete({ where: { appId_eventType: { appId: id, eventType } } })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}
