import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { limpiarAuditoriaSiTocaEnSegundoPlano } from "@/lib/audit";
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
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id);
  if (s instanceof NextResponse) return s;

  // Aprovecha la visita para tirar lo caducado. No espera al resultado.
  limpiarAuditoriaSiTocaEnSegundoPlano();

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
