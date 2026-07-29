import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

// POST: crea o actualiza (por nombre) una herramienta de la app.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const name = String(b.name ?? "").trim();

  // Alternar la conexión de una herramienta existente, sin tocar el resto.
  if (typeof b.enabled === "boolean" && name) {
    await prisma.appTool
      .update({
        where: { appId_name: { appId: id, name } },
        data: { enabled: b.enabled },
      })
      .catch(() => null);
    return NextResponse.json({ ok: true });
  }

  const description = String(b.description ?? "").trim();
  const endpoint = String(b.endpoint ?? "").trim();
  const schema = String(b.schema ?? "").trim();
  // Permiso que exige la herramienta ("orders:view"…). Vacío = para todos.
  const requiredScope = String(b.requiredScope ?? "").trim() || null;

  if (!name || !description || !endpoint || !schema) {
    return new NextResponse(
      "Faltan campos (name, description, endpoint, schema)",
      { status: 400 },
    );
  }
  // Valida que el schema sea JSON válido antes de guardarlo.
  try {
    JSON.parse(schema);
  } catch {
    return new NextResponse("El schema no es JSON válido", { status: 400 });
  }

  const app = await prisma.app.findUnique({ where: { id } });
  if (!app) return new NextResponse("App no encontrada", { status: 404 });

  await prisma.appTool.upsert({
    where: { appId_name: { appId: id, name } },
    update: { description, endpoint, schema, requiredScope },
    create: { appId: id, name, description, endpoint, schema, requiredScope },
  });

  return NextResponse.json({ ok: true });
}

// DELETE: quita una herramienta por nombre. Query: ?name=consultar_plano
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const name = req.nextUrl.searchParams.get("name") ?? "";
  if (!name) return new NextResponse("Falta 'name'", { status: 400 });

  await prisma.appTool
    .delete({ where: { appId_name: { appId: id, name } } })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}
