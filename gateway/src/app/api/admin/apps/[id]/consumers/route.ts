import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { generarClave, hashDeClave, prefijoVisible } from "@/lib/api-keys";

export const runtime = "nodejs";

/** GET: lista las claves. Nunca la clave en sí, solo con qué reconocerla. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const claves = await prisma.apiConsumer.findMany({
    where: { appId: id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      enabled: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ claves });
}

/**
 * POST: crea una clave nueva.
 *
 * Es la ÚNICA vez que se devuelve en claro. Después solo queda su hash, así
 * que si el cliente la pierde hay que revocarla y darle otra — que es
 * justamente lo que debe pasar con un secreto perdido.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim();
  if (!name) return new NextResponse("Falta el nombre", { status: 400 });

  const app = await prisma.app.findUnique({ where: { id } });
  if (!app) return new NextResponse("Agente no encontrado", { status: 404 });

  const clave = generarClave();
  await prisma.apiConsumer.create({
    data: {
      appId: id,
      name,
      keyHash: hashDeClave(clave),
      keyPrefix: prefijoVisible(clave),
    },
  });

  return NextResponse.json({ clave });
}

/** PATCH: activa o desactiva una clave sin borrarla. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const b = await req.json().catch(() => null);
  const consumerId = String(b?.consumerId ?? "");
  if (!consumerId || typeof b?.enabled !== "boolean") {
    return new NextResponse("Faltan consumerId o enabled", { status: 400 });
  }

  await prisma.apiConsumer
    .updateMany({
      where: { id: consumerId, appId: id }, // appId: que no toque las de otro agente
      data: { enabled: b.enabled },
    })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}

/** DELETE: revoca una clave definitivamente. Query: ?consumerId=... */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const consumerId = req.nextUrl.searchParams.get("consumerId") ?? "";
  if (!consumerId) return new NextResponse("Falta consumerId", { status: 400 });

  await prisma.apiConsumer
    .deleteMany({ where: { id: consumerId, appId: id } })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}
