import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

// POST: crea o actualiza (por tipo de evento) una regla de proactividad.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const eventType = String(b.eventType ?? "").trim();
  const instruction = String(b.instruction ?? "").trim();

  if (!eventType || !instruction) {
    return new NextResponse("Faltan campos (eventType, instruction)", {
      status: 400,
    });
  }

  const app = await prisma.app.findUnique({ where: { id } });
  if (!app) return new NextResponse("App no encontrada", { status: 404 });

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
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const eventType = req.nextUrl.searchParams.get("eventType") ?? "";
  if (!eventType) return new NextResponse("Falta 'eventType'", { status: 400 });

  await prisma.proactiveRule
    .delete({ where: { appId_eventType: { appId: id, eventType } } })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}
