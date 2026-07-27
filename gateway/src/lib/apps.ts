/**
 * Acceso a apps desde la base de datos (F1).
 *
 * La identidad de la app llega por `appToken` (server-to-server). La key del
 * proveedor se guarda cifrada y se descifra solo aquí, en el servidor.
 */

import type { App, AppApiKey, AppTool, AppMcpServer } from "@prisma/client";
import { prisma } from "./db";
import { decrypt } from "./crypto";

export type Provider = "openai" | "anthropic";
export type AppWithKeys = App & {
  apiKeys: AppApiKey[];
  tools: AppTool[];
  mcpServers: AppMcpServer[];
};

/** Resuelve una app activa por su appToken. */
export async function getAppByToken(
  token: string,
): Promise<AppWithKeys | null> {
  if (!token) return null;
  return prisma.app.findFirst({
    where: { appToken: token, active: true },
    include: { apiKeys: true, tools: true, mcpServers: true },
  });
}

/**
 * ¿El token es válido pero la app está desactivada?
 *
 * Solo se usa para dar un mensaje claro cuando el admin apaga un agente: sin
 * esto, apagarlo se ve igual que poner mal el token, y cuesta entender qué
 * pasó. Solo se consulta en el camino de error.
 */
export async function isAppDisabled(token: string): Promise<boolean> {
  if (!token) return false;
  const a = await prisma.app.findFirst({
    where: { appToken: token, active: false },
    select: { id: true },
  });
  return Boolean(a);
}

/** Resuelve una app activa por su slug (solo para el proxy demo local). */
export async function getAppBySlug(
  slug: string,
): Promise<AppWithKeys | null> {
  if (!slug) return null;
  return prisma.app.findFirst({
    where: { slug, active: true },
    include: { apiKeys: true, tools: true, mcpServers: true },
  });
}

/** Arma el system prompt inyectando el contexto de sesión que envía la app. */
export function buildSystem(app: AppWithKeys, context: unknown): string {
  if (context === undefined || context === null || context === "") {
    return app.systemPrompt;
  }
  const ctx =
    typeof context === "string" ? context : JSON.stringify(context, null, 2);
  return `${app.systemPrompt}\n\n[Contexto actual de la app]\n${ctx}`;
}

/** Metadatos públicos de la app para que el widget se auto-configure. */
export type AppMeta = {
  name: string;
  avatarEmoji: string;
  accentColor: string;
  allowImages: boolean;
  allowVoice: boolean;
  /** Animaciones de "vida" activadas para el orbe. */
  idleAnimations: string[];
};

export function buildMeta(app: AppWithKeys): AppMeta {
  return {
    name: app.name,
    avatarEmoji: app.avatarEmoji,
    accentColor: app.accentColor,
    allowImages: app.allowImages,
    allowVoice: app.allowVoice,
    idleAnimations: (app.idleAnimations ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

/**
 * Filtra las partes de imagen de mensajes de usuario si la app no permite
 * adjuntar imágenes. Defensa en profundidad: el widget ya oculta el botón,
 * pero el servidor no debe confiar solo en eso.
 */
export function sanitizeMessages(
  app: AppWithKeys,
  messages: unknown,
): unknown {
  if (app.allowImages || !Array.isArray(messages)) return messages;
  return messages.map((m) => {
    if (m && typeof m === "object" && Array.isArray((m as { content?: unknown }).content)) {
      const content = (m as { content: { type?: string }[] }).content;
      const filtered = content.filter((part) => part?.type !== "image");
      return { ...(m as object), content: filtered };
    }
    return m;
  });
}

/** Descifra la key del proveedor que usa la app (o null si no tiene). */
export function resolveApiKey(app: AppWithKeys): string | null {
  const rec = app.apiKeys.find((k) => k.provider === app.provider);
  if (!rec) return null;
  return decrypt(rec.keyCipher);
}

/**
 * Clave de un proveedor concreto, no necesariamente el principal.
 *
 * Hace falta en dos sitios: la moderación de OpenAI (gratuita, se puede usar
 * aunque el agente hable con Claude) y el proveedor de respaldo.
 */
export function resolveApiKeyFor(
  app: AppWithKeys,
  provider: string,
): string | null {
  const rec = app.apiKeys.find((k) => k.provider === provider);
  if (!rec) return null;
  try {
    return decrypt(rec.keyCipher);
  } catch {
    return null; // clave maestra cambiada: se trata como si no hubiera clave
  }
}

/**
 * Lista de apps para las páginas de prueba locales.
 *
 * ⚠️ NUNCA devuelve el `appToken`: las páginas de prueba trabajan por `slug`
 * contra el proxy interno, igual que haría una app real con su propio proxy.
 * Así ningún endpoint expone tokens al navegador.
 */
export async function listAppsForDev() {
  const apps = await prisma.app.findMany({
    where: { active: true },
    include: { apiKeys: true },
    orderBy: { name: "asc" },
  });
  return apps.map((a) => ({
    slug: a.slug,
    name: a.name,
    provider: a.provider,
    model: a.model,
    hasKey: a.apiKeys.some((k) => k.provider === a.provider),
    showUsage: a.showUsage,
  }));
}
