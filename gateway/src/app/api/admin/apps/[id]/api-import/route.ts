import { bloqueoDePlan } from "@/lib/funciones-plan";
import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { encrypt } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import {
  METODOS_HTTP,
  guardarEndpointsImportados,
  type CandidatoParaGuardar,
} from "@/lib/api-import";

export const runtime = "nodejs";

/** GET: los grupos de API importada de este agente, con sus herramientas. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id);
  if (s instanceof NextResponse) return s;

  const grupos = await prisma.apiImportada.findMany({
    where: { appId: id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      baseUrl: true,
      specUrl: true,
      soloLectura: true,
      updatedAt: true,
      authCipher: true, // se usa solo para el booleano de abajo, nunca se devuelve
      tools: {
        select: { name: true, method: true, endpoint: true, enabled: true },
      },
    },
  });

  return NextResponse.json({
    grupos: grupos.map((g) => ({
      id: g.id,
      name: g.name,
      baseUrl: g.baseUrl,
      specUrl: g.specUrl ?? "",
      soloLectura: g.soloLectura,
      updatedAt: g.updatedAt,
      // solo se indica SI tiene autenticación, nunca la cabecera en sí
      hasAuth: Boolean(g.authCipher),
      tools: g.tools,
    })),
  });
}

/**
 * POST: guarda (o reimporta) un grupo, con los endpoints que el
 * administrador marcó en la vista previa.
 *
 * Reimportar preserva el `enabled` de lo que ya existía: si activaste tres
 * endpoints la semana pasada, volver a importar el mismo Swagger no te los
 * apaga. Solo los endpoints NUEVOS nacen con el `enabled` que traigan.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const sinPlan = await bloqueoDePlan(s.empresaId, "herramientas");
  if (sinPlan) return new NextResponse(sinPlan, { status: 402 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const name = String(b.name ?? "").trim();
  const baseUrl = String(b.baseUrl ?? "").trim().replace(/\/+$/, "");
  const specUrl = String(b.specUrl ?? "").trim() || null;
  const soloLectura = b.soloLectura !== false;
  const seleccionados = Array.isArray(b.seleccionados)
    ? (b.seleccionados as CandidatoParaGuardar[])
    : [];

  if (!name) return new NextResponse("Falta el nombre del grupo", { status: 400 });
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    return new NextResponse("La URL base debe empezar por http:// o https://", { status: 400 });
  }
  if (seleccionados.length === 0) {
    return new NextResponse("No se marcó ningún endpoint", { status: 400 });
  }
  for (const c of seleccionados) {
    if (!METODOS_HTTP.includes(c.method)) {
      return new NextResponse(`Método inválido: ${c.method}`, { status: 400 });
    }
  }

  // La cabecera de auth se guarda cifrada. `auth` ausente = no tocar la que
  // ya hubiera; cadena vacía = quitarla.
  const auth = typeof b.auth === "string" ? b.auth.trim() : undefined;

  const grupo = await prisma.apiImportada.upsert({
    where: { appId_name: { appId: id, name } },
    create: {
      appId: id,
      name,
      baseUrl,
      specUrl,
      soloLectura,
      authCipher: auth ? encrypt(auth) : null,
    },
    update: {
      baseUrl,
      specUrl,
      soloLectura,
      ...(auth !== undefined ? { authCipher: auth ? encrypt(auth) : null } : {}),
    },
  });

  const { creados, actualizados, omitidosPorNombre } = await guardarEndpointsImportados(
    id,
    grupo.id,
    baseUrl,
    seleccionados,
  );

  return NextResponse.json({ ok: true, id: grupo.id, creados, actualizados, omitidosPorNombre });
}
