import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { probarServidor } from "@/lib/mcp";

export const runtime = "nodejs";

/**
 * Prueba de conexión desde el panel: se conecta al servidor MCP, lista sus
 * herramientas y cierra. Sirve para ver qué va a recibir el agente ANTES de
 * dejarlo conectado, y para diagnosticar si algo falla.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;

  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim();
  if (!name) return new NextResponse("Falta 'name'", { status: 400 });

  const srv = await prisma.appMcpServer.findUnique({
    where: { appId_name: { appId: id, name } },
  });
  if (!srv) return new NextResponse("Servidor no encontrado", { status: 404 });

  return NextResponse.json(await probarServidor(srv));
}
