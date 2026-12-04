import { esRostro, rostroLibre } from "@/lib/rostros";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { sesionActual } from "@/lib/admin-auth";
import { ajustesDelGateway } from "@/lib/ajustes";
import { notificar } from "@/lib/notificaciones";
import {
  filtroDeAgentes,
  propietarioDeNuevoAgente,
  puedeEditar,
} from "@/lib/propiedad";
import { prisma } from "@/lib/db";
import { motivoSinCupoDeAgentes } from "@/lib/empresas";

export const runtime = "nodejs";

const PROVIDERS = ["openai", "anthropic"];

function newAppToken(): string {
  return "app_" + crypto.randomBytes(20).toString("hex");
}

// GET: lista las apps que puede ver quien pregunta (sin exponer keys en claro).
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });

  const apps = await prisma.app.findMany({
    where: filtroDeAgentes(sesion), // el propietario ve todo; el resto, lo suyo
    include: {
      apiKeys: true,
      tools: true,
      rules: true,
      mcpServers: true,
      owner: { select: { username: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // total de tokens consumidos por app, solo de las que se van a devolver
  const totals = await prisma.usageLog.groupBy({
    by: ["appId"],
    where: { appId: { in: apps.map((a) => a.id) } },
    _sum: { totalTokens: true },
  });
  const totalByApp = new Map(
    totals.map((t) => [t.appId, t._sum.totalTokens ?? 0]),
  );

  return NextResponse.json({
    apps: apps.map((a) => ({
      id: a.id,
      slug: a.slug,
      name: a.name,
      provider: a.provider,
      model: a.model,
      temperature: a.temperature,
      systemPrompt: a.systemPrompt,
      active: a.active,
      showUsage: a.showUsage,
      usageTotal: totalByApp.get(a.id) ?? 0,
      // Quién lo creó. Solo tiene sentido enseñarlo al propietario, que es el
      // único que ve agentes de otros; para el resto siempre sería su nombre.
      ownerId: a.ownerId,
      ownerName: a.owner ? a.owner.name : null,
      ownerUsername: a.owner ? a.owner.username : null,
      avatarEmoji: a.avatarEmoji,
      accentColor: a.accentColor,
      persona: a.persona ?? "",
      rol: a.rol ?? "",
      allowImages: a.allowImages,
      allowVoice: a.allowVoice,
      idleAnimations: a.idleAnimations ?? "",
      proactive: a.proactive,
      proactiveCooldownSec: a.proactiveCooldownSec,
      allowedOrigins: a.allowedOrigins ?? "",
      rateLimitPerMin: a.rateLimitPerMin,
      rateLimitPerUserMin: a.rateLimitPerUserMin,
      filesDir: a.filesDir ?? "",
      responseStyle: a.responseStyle,
      maxOutputTokens: a.maxOutputTokens,
      historyDays: a.historyDays,
      moderation: a.moderation,
      moderationMaxChars: a.moderationMaxChars,
      moderationBlocklist: a.moderationBlocklist ?? "",
      fallbackProvider: a.fallbackProvider ?? "",
      fallbackModel: a.fallbackModel ?? "",
      flowLayout: a.flowLayout ?? "",
      hasToolSecret: Boolean(a.toolSecret), // nunca se devuelve el secreto
      rules: a.rules.map((r) => ({
        eventType: r.eventType,
        instruction: r.instruction,
        enabled: r.enabled,
      })),
      appToken: a.appToken,
      // solo indicamos QUÉ proveedores tienen key, nunca la key
      keys: a.apiKeys.map((k) => k.provider),
      tools: a.tools.map((t) => ({
        name: t.name,
        description: t.description,
        endpoint: t.endpoint,
        schema: t.schema,
        enabled: t.enabled,
        requiredScope: t.requiredScope,
        method: t.method,
        // Si viene de una API importada, y de cuál — para agrupar en el
        // panel y para que "Añadir herramienta" no la deje editar a mano.
        apiImportadaId: t.apiImportadaId,
      })),
      mcpServers: a.mcpServers.map((s) => ({
        name: s.name,
        url: s.url,
        transport: s.transport,
        enabled: s.enabled,
        // solo si tiene auth, nunca el valor
        hasAuth: Boolean(s.authCipher),
        requiredScope: s.requiredScope,
      })),
    })),
  });
}

// POST: crea una app nueva, a nombre de quien la crea.
export async function POST(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  if (!puedeEditar(sesion)) {
    return new NextResponse("Tu rol no permite crear agentes", { status: 403 });
  }

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  // Proveedor, modelo y límite salen de Configuración → Parámetros del
  // gateway cuando el formulario no los manda. Antes esos ajustes se
  // guardaban y no los leía nadie: el agente nacía siempre con lo que
  // estuviera escrito a mano en el código.
  const ajustes = await ajustesDelGateway(sesion.empresaId);

  const sinCupo = await motivoSinCupoDeAgentes(sesion.empresaId);
  if (sinCupo) return new NextResponse(sinCupo, { status: 402 });

  const slug = String(b.slug ?? "").trim();
  const name = String(b.name ?? "").trim();
  const provider = String(b.provider ?? "").trim() || ajustes.defaultProvider;
  const model = String(b.model ?? "").trim() || ajustes.defaultModel;

  if (!slug || !name || !model) {
    return new NextResponse("Faltan campos (slug, name, model)", { status: 400 });
  }
  if (!PROVIDERS.includes(provider)) {
    return new NextResponse("Proveedor inválido", { status: 400 });
  }

  const exists = await prisma.app.findUnique({ where: { slug } });
  if (exists) {
    // El slug es único en toda la plataforma (va en las URLs del widget).
    return new NextResponse(`El identificador "${slug}" ya está en uso. Prueba con otro.`, { status: 409 });
  }

  const app = await prisma.app.create({
    data: {
      slug,
      name,
      provider,
      model,
      temperature: typeof b.temperature === "number" ? b.temperature : 0.7,
      systemPrompt: String(b.systemPrompt ?? ""),
      appToken: newAppToken(),
      ownerId: propietarioDeNuevoAgente(sesion),
      empresaId: sesion.empresaId,
      rateLimitPerMin: ajustes.defaultRateLimit,
      persona: esRostro(b.persona)
        ? b.persona
        : rostroLibre(
            (await prisma.app.findMany({ where: { empresaId: sesion.empresaId }, select: { persona: true } })).map(
              (a) => a.persona,
            ),
          ),
    },
  });

  notificar(sesion.empresaId, {
    evento: "agente_creado",
    mensaje: `${sesion.name} creó el agente "${app.name}".`,
    datos: { id: app.id, slug: app.slug, provider, model },
  });

  return NextResponse.json({ id: app.id });
}
