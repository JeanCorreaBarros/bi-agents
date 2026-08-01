import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { encrypt } from "@/lib/crypto";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * PATCH: cambia el candado de solo-lectura, la autenticación o el nombre de
 * un grupo entero, sin tocar sus endpoints uno por uno (eso lo hace la ruta
 * de siempre: PATCH /apps/[id]/tools con {name, enabled}).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; importId: string }> },
) {
  const { id, importId } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const grupo = await prisma.apiImportada.findFirst({
    where: { id: importId, appId: id },
  });
  if (!grupo) return new NextResponse("Grupo no encontrado", { status: 404 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const data: Record<string, unknown> = {};
  if (typeof b.name === "string" && b.name.trim()) data.name = b.name.trim();
  if (typeof b.soloLectura === "boolean") data.soloLectura = b.soloLectura;
  // auth: string vacía = quitarla; ausente = no tocarla.
  if (typeof b.auth === "string") {
    data.authCipher = b.auth.trim() ? encrypt(b.auth.trim()) : null;
  }

  if (Object.keys(data).length === 0) {
    return new NextResponse("Nada que actualizar", { status: 400 });
  }

  await prisma.apiImportada.update({ where: { id: importId }, data });
  return NextResponse.json({ ok: true });
}

/**
 * DELETE: borra el grupo Y las herramientas que trajo (cascade en el
 * esquema). Las herramientas creadas a mano con ese mismo agente no se ven
 * afectadas: solo caen las que tienen este `apiImportadaId`.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; importId: string }> },
) {
  const { id, importId } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const borrado = await prisma.apiImportada.deleteMany({
    where: { id: importId, appId: id },
  });
  if (borrado.count === 0) {
    return new NextResponse("Grupo no encontrado", { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
