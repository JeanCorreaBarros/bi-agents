import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { isAuthed } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const PROVIDERS = ["openai", "anthropic"];

function newAppToken(): string {
  return "app_" + crypto.randomBytes(20).toString("hex");
}

// GET: lista todas las apps con su config (sin exponer keys en claro).
export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });

  const apps = await prisma.app.findMany({
    include: { apiKeys: true, tools: true, rules: true, mcpServers: true },
    orderBy: { createdAt: "asc" },
  });

  // total de tokens consumidos por app
  const totals = await prisma.usageLog.groupBy({
    by: ["appId"],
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
      avatarEmoji: a.avatarEmoji,
      accentColor: a.accentColor,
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

// POST: crea una app nueva.
export async function POST(req: NextRequest) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const slug = String(b.slug ?? "").trim();
  const name = String(b.name ?? "").trim();
  const provider = String(b.provider ?? "").trim();
  const model = String(b.model ?? "").trim();

  if (!slug || !name || !model) {
    return new NextResponse("Faltan campos (slug, name, model)", { status: 400 });
  }
  if (!PROVIDERS.includes(provider)) {
    return new NextResponse("Proveedor inválido", { status: 400 });
  }

  const exists = await prisma.app.findUnique({ where: { slug } });
  if (exists) {
    return new NextResponse(`Ya existe una app con slug "${slug}"`, { status: 409 });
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
    },
  });

  return NextResponse.json({ id: app.id });
}
