import { bloqueoDePlan } from "@/lib/funciones-plan";
import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { prisma } from "@/lib/db";
import { encrypt } from "@/lib/crypto";

export const runtime = "nodejs";

const TRANSPORTES = ["http", "sse"];

// POST: da de alta o actualiza un servidor MCP de la app.
//
// Si el cuerpo trae solo { name, enabled } se limita a conectar/desconectar,
// sin tocar la url ni la autenticación (igual que las herramientas).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const sinPlan = await bloqueoDePlan(s.empresaId, "mcp");
  if (sinPlan) return new NextResponse(sinPlan, { status: 402 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const name = String(b.name ?? "").trim();
  if (!name) return new NextResponse("Falta 'name'", { status: 400 });

  if (typeof b.enabled === "boolean" && b.url === undefined) {
    await prisma.appMcpServer
      .update({
        where: { appId_name: { appId: id, name } },
        data: { enabled: b.enabled },
      })
      .catch(() => null);
    return NextResponse.json({ ok: true });
  }

  const url = String(b.url ?? "").trim();
  const transport = String(b.transport ?? "http").trim();
  const auth = String(b.auth ?? "").trim();
  // Permiso que exige todo el servidor ("products:edit"…). Vacío = para todos.
  const requiredScope = String(b.requiredScope ?? "").trim() || null;

  if (!url) return new NextResponse("Falta 'url'", { status: 400 });
  if (!/^https?:\/\//i.test(url)) {
    return new NextResponse("La url debe empezar por http:// o https://", {
      status: 400,
    });
  }
  if (!TRANSPORTES.includes(transport)) {
    return new NextResponse("Transporte inválido (http o sse)", { status: 400 });
  }
  // El nombre se usa como prefijo de herramientas si hay colisión.
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
    return new NextResponse(
      "El nombre solo puede tener letras, números, guión y guión bajo",
      { status: 400 },
    );
  }

  // La cabecera de auth se guarda cifrada, nunca en claro.
  // Cadena vacía = el admin quiere quitarla; ausente = dejarla como está.
  const authCipher =
    b.auth === undefined ? undefined : auth ? encrypt(auth) : null;

  await prisma.appMcpServer.upsert({
    where: { appId_name: { appId: id, name } },
    update: {
      url,
      transport,
      requiredScope,
      ...(authCipher !== undefined ? { authCipher } : {}),
    },
    create: {
      appId: id,
      name,
      url,
      transport,
      requiredScope,
      authCipher: authCipher ?? null,
    },
  });

  return NextResponse.json({ ok: true });
}

// DELETE: quita un servidor por nombre. Query: ?name=tienda
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const name = req.nextUrl.searchParams.get("name") ?? "";
  if (!name) return new NextResponse("Falta 'name'", { status: 400 });

  await prisma.appMcpServer
    .delete({ where: { appId_name: { appId: id, name } } })
    .catch(() => null);

  return NextResponse.json({ ok: true });
}
