import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { prisma } from "@/lib/db";
import { borrarTodo } from "@/lib/history";

export const runtime = "nodejs";

/**
 * GET: cuánto historial hay guardado.
 *
 * Devuelve solo NÚMEROS, nunca el contenido de las conversaciones. El panel
 * es para administrar el agente, no para leer lo que hablan los clientes; si
 * algún día hace falta, que sea una decisión consciente y no algo que ya
 * estaba ahí.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id);
  if (s instanceof NextResponse) return s;

  const [conversaciones, mensajes, usuarios] = await Promise.all([
    prisma.conversation.count({ where: { appId: id } }),
    prisma.message.count({ where: { conversation: { appId: id } } }),
    prisma.conversation.findMany({
      where: { appId: id },
      distinct: ["userKey"],
      select: { userKey: true },
    }),
  ]);

  return NextResponse.json({
    conversaciones,
    mensajes,
    usuarios: usuarios.length,
  });
}

/** DELETE: borra TODO el historial de la app. No se puede deshacer. */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const borradas = await borrarTodo(id);
  return NextResponse.json({ ok: true, borradas });
}
