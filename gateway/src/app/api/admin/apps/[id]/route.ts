import { esRostro } from "@/lib/rostros";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { bloqueoDePlan } from "@/lib/funciones-plan";
import { notificar } from "@/lib/notificaciones";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const PROVIDERS = ["openai", "anthropic"];

// PATCH: actualiza la config de una app.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const data: Record<string, unknown> = {};
  if (typeof b.name === "string") data.name = b.name.trim();
  if (typeof b.model === "string") data.model = b.model.trim();
  if (typeof b.systemPrompt === "string") data.systemPrompt = b.systemPrompt;
  if (typeof b.temperature === "number") data.temperature = b.temperature;
  if (typeof b.active === "boolean") data.active = b.active;
  if (typeof b.showUsage === "boolean") data.showUsage = b.showUsage;
  if (typeof b.avatarEmoji === "string" && b.avatarEmoji.trim()) {
    data.avatarEmoji = [...b.avatarEmoji.trim()].slice(0, 4).join(""); // máx. unos pocos code points (emoji)
  }
  if (typeof b.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(b.accentColor)) {
    data.accentColor = b.accentColor;
  }
  // Todo agente tiene rostro: solo se acepta uno del elenco, nunca quitarlo.
  if (esRostro(b.persona)) data.persona = b.persona;
  if (typeof b.rol === "string") data.rol = b.rol.trim().slice(0, 60) || null;
  if (typeof b.allowImages === "boolean") data.allowImages = b.allowImages;
  if (typeof b.allowVoice === "boolean") data.allowVoice = b.allowVoice;
  if (typeof b.idleAnimations === "string") data.idleAnimations = b.idleAnimations;
  if (typeof b.proactive === "boolean") data.proactive = b.proactive;
  if (typeof b.proactiveCooldownSec === "number" && b.proactiveCooldownSec >= 0) {
    data.proactiveCooldownSec = Math.round(b.proactiveCooldownSec);
  }
  if (typeof b.allowedOrigins === "string") {
    data.allowedOrigins = b.allowedOrigins.trim() || null;
  }
  if (typeof b.rateLimitPerMin === "number" && b.rateLimitPerMin >= 0) {
    data.rateLimitPerMin = Math.round(b.rateLimitPerMin);
  }
  if (typeof b.rateLimitPerUserMin === "number" && b.rateLimitPerUserMin >= 0) {
    data.rateLimitPerUserMin = Math.round(b.rateLimitPerUserMin);
  }
  // Carpeta de archivos de este agente (MCP integrados). Vacío = la suya
  // dentro de la raíz común.
  //
  // Se exige ruta ABSOLUTA: una relativa se resolvería contra el directorio
  // de trabajo del servidor y crearía la carpeta en un sitio inesperado, sin
  // avisar. Vale más rechazarla y decir por qué.
  if (typeof b.filesDir === "string") {
    const dir = b.filesDir.trim();
    if (dir && !path.isAbsolute(dir)) {
      return new NextResponse(
        "La carpeta debe ser una ruta absoluta (ej. C:\\Users\\tu-usuario\\archivos o /data/archivos). " +
          "Con una ruta relativa se crearía en un sitio inesperado del servidor.",
        { status: 400 },
      );
    }
    data.filesDir = dir || null;
  }
  if (typeof b.flowLayout === "string") data.flowLayout = b.flowLayout || null;

  // Reasignar el dueño. Solo el propietario del gateway: si un administrador
  // pudiera hacerlo, se pasaría a sí mismo los agentes de cualquiera y el
  // aislamiento no valdría nada. Cadena vacía = dejarlo sin dueño.
  if (typeof b.ownerId === "string") {
    if (s.role !== "owner") {
      return new NextResponse(
        "Solo el propietario puede cambiar de dueño un agente",
        { status: 403 },
      );
    }
    const destino = b.ownerId.trim();
    if (!destino) {
      data.ownerId = null;
    } else {
      // Solo usuarios de la MISMA empresa: un agente no puede regalarse a
      // alguien de fuera (ni descubrir ids de otras empresas probando).
      const u = await prisma.adminUser.findFirst({
        where: { id: destino, empresaId: s.empresaId },
        select: { id: true, active: true },
      });
      if (!u) return new NextResponse("Ese usuario no existe", { status: 400 });
      // Un dueño que no puede entrar deja el agente tan inaccesible como si
      // no tuviera dueño, pero además sin avisar a nadie.
      if (!u.active) {
        return new NextResponse("Ese usuario está desactivado", { status: 400 });
      }
      data.ownerId = u.id;
    }
  }
  // El secreto de herramientas se escribe pero nunca se lee de vuelta.
  if (typeof b.toolSecret === "string") {
    data.toolSecret = b.toolSecret.trim() || null;
  }
  if (typeof b.provider === "string") {
    if (!PROVIDERS.includes(b.provider)) {
      return new NextResponse("Proveedor inválido", { status: 400 });
    }
    data.provider = b.provider;
  }

  // --- Longitud de las respuestas (F9) ---
  if (typeof b.responseStyle === 'string') {
    const e = b.responseStyle.trim();
    if (!['breve', 'normal', 'detallado'].includes(e)) {
      return new NextResponse('Estilo de respuesta inválido', { status: 400 });
    }
    data.responseStyle = e;
  }
  if (typeof b.maxOutputTokens === 'number' && b.maxOutputTokens >= 0) {
    data.maxOutputTokens = Math.round(b.maxOutputTokens);
  }

  // --- Historial (F8) ---
  if (typeof b.historyDays === "number" && b.historyDays >= 0) {
    data.historyDays = Math.round(b.historyDays);
  }

  // --- Moderación (F6) ---
  if (typeof b.moderation === "boolean") data.moderation = b.moderation;
  if (typeof b.moderationMaxChars === "number" && b.moderationMaxChars >= 0) {
    data.moderationMaxChars = Math.round(b.moderationMaxChars);
  }
  if (typeof b.moderationBlocklist === "string") {
    data.moderationBlocklist = b.moderationBlocklist.trim() || null;
  }

  // --- Proveedor de respaldo (F6) ---
  // Cadena vacía = quitar el respaldo. Los dos campos van juntos: uno solo no
  // sirve de nada, así que si falta el modelo se anula el respaldo entero.
  if (typeof b.fallbackProvider === "string") {
    const p = b.fallbackProvider.trim();
    if (p && !PROVIDERS.includes(p)) {
      return new NextResponse("Proveedor de respaldo inválido", { status: 400 });
    }
    data.fallbackProvider = p || null;
    if (!p) data.fallbackModel = null;
  }
  if (typeof b.fallbackModel === "string") {
    data.fallbackModel = b.fallbackModel.trim() || null;
  }

  // Lo que se ENCIENDE tiene que entrar en el plan; apagar siempre se puede.
  for (const [campo, funcion] of [["proactive", "proactividad"], ["moderation", "auditoria"]] as const) {
    if (data[campo] === true) {
      const sinPlan = await bloqueoDePlan(s.empresaId, funcion);
      if (sinPlan) return new NextResponse(sinPlan, { status: 402 });
    }
  }

  if (Object.keys(data).length === 0) {
    return new NextResponse("Nada que actualizar", { status: 400 });
  }

  await prisma.app.update({ where: { id }, data });
  return NextResponse.json({ ok: true });
}

// DELETE: borra la app (y sus keys, por cascade).
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  // El nombre se lee antes de borrarlo: después ya no hay a quién preguntar.
  const borrado = await prisma.app.findUnique({
    where: { id },
    select: { name: true, slug: true },
  });

  await prisma.app.delete({ where: { id } });

  notificar(s.empresaId, {
    evento: "agente_borrado",
    mensaje: `${s.name} borró el agente "${borrado?.name ?? id}".`,
    datos: { id, slug: borrado?.slug },
  });

  return NextResponse.json({ ok: true });
}
