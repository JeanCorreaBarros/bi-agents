import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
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
  const { id } = await params;
  // Escritura aunque solo "pruebe": el gateway sale a internet usando la
  // credencial guardada del servidor MCP. Eso no lo hace quien solo mira.
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim();
  if (!name) return new NextResponse("Falta 'name'", { status: 400 });

  const srv = await prisma.appMcpServer.findUnique({
    where: { appId_name: { appId: id, name } },
  });
  if (!srv) return new NextResponse("Servidor no encontrado", { status: 404 });

  return NextResponse.json(await probarServidor(srv));
}
