import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * GET: auditoría de herramientas de la app (F5) — las últimas 50 ejecuciones,
 * con quién (userKey), qué herramienta, argumentos recortados y resultado.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const llamadas = await prisma.toolCallLog.findMany({
    where: { appId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      userKey: true,
      tool: true,
      args: true,
      ok: true,
      ms: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ llamadas });
}
