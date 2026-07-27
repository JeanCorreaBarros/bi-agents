import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { encrypt } from "@/lib/crypto";

export const runtime = "nodejs";

const PROVIDERS = ["openai", "anthropic"];

// POST: guarda (cifrada) la key de un proveedor para esta app.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const provider = String(b.provider ?? "").trim();
  const key = String(b.key ?? "").trim();

  if (!PROVIDERS.includes(provider)) {
    return new NextResponse("Proveedor inválido", { status: 400 });
  }
  if (!key) {
    return new NextResponse("Falta la key", { status: 400 });
  }

  const app = await prisma.app.findUnique({ where: { id } });
  if (!app) return new NextResponse("App no encontrada", { status: 404 });

  await prisma.appApiKey.upsert({
    where: { appId_provider: { appId: id, provider } },
    update: { keyCipher: encrypt(key) }, // se cifra aquí, en el servidor
    create: { appId: id, provider, keyCipher: encrypt(key) },
  });

  return NextResponse.json({ ok: true });
}

// DELETE: quita la key de un proveedor. Query: ?provider=openai
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const provider = req.nextUrl.searchParams.get("provider") ?? "";
  if (!PROVIDERS.includes(provider)) {
    return new NextResponse("Proveedor inválido", { status: 400 });
  }

  await prisma.appApiKey
    .delete({ where: { appId_provider: { appId: id, provider } } })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}
