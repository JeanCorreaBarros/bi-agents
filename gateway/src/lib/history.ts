/**
 * Historial de conversaciones por usuario (F8).
 *
 * QUIÉN ES EL USUARIO
 * -------------------
 * `userKey` identifica a quien habla. Lo manda el servidor de tu app en la
 * cabecera `x-user-key` cuando hace de proxy hacia el gateway — igual que ya
 * hace con `x-app-token`. Nunca lo pone el navegador: si lo pusiera, bastaría
 * con cambiarlo en las herramientas del navegador para leer las
 * conversaciones de otra persona.
 *
 * Para visitantes sin cuenta, el widget genera una clave aleatoria que guarda
 * en su propio navegador. Es "su" historial mientras no borre los datos del
 * sitio, y no permite llegar al de nadie más porque es imposible de adivinar.
 *
 * QUÉ SE GUARDA
 * -------------
 * El texto de los mensajes. Es contenido de personas reales, así que:
 *   - se puede apagar por app (`historyDays = 0`),
 *   - caduca solo pasados N días,
 *   - el usuario puede borrar sus conversaciones,
 *   - y NUNCA aparece en los logs (ver `log.ts`).
 */

import { prisma } from "./db";
import type { AppWithKeys } from "./apps";

/** Cuántos mensajes se recuerdan como contexto al seguir una conversación. */
const MAX_CONTEXTO = 20;
/** Los títulos son un resumen para la lista, no el mensaje entero. */
const LARGO_TITULO = 60;

export type MensajeGuardado = {
  role: "user" | "assistant";
  content: string;
  proactive: boolean;
  createdAt: string;
};

export type ResumenConversacion = {
  id: string;
  title: string;
  updatedAt: string;
  mensajes: number;
};

export const historialActivo = (app: { historyDays: number }) =>
  app.historyDays > 0;

function titulo(texto: string): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= LARGO_TITULO) return limpio || "Conversación";
  return limpio.slice(0, LARGO_TITULO).trimEnd() + "…";
}

/**
 * Devuelve la conversación indicada si es de este usuario, o crea una nueva.
 *
 * La comprobación `userKey` no es decorativa: sin ella, mandar el id de otra
 * conversación dejaría escribir (y leer) en la de otra persona.
 */
export async function abrirConversacion(
  app: AppWithKeys,
  userKey: string,
  conversationId: string | null,
  primerMensaje: string,
): Promise<string | null> {
  if (!historialActivo(app) || !userKey) return null;

  if (conversationId) {
    const existente = await prisma.conversation.findFirst({
      where: { id: conversationId, appId: app.id, userKey },
      select: { id: true },
    });
    if (existente) return existente.id;
    // Id que no existe o que no es suyo: se empieza una nueva, sin avisar de
    // cuál de las dos cosas era.
  }

  const nueva = await prisma.conversation.create({
    data: { appId: app.id, userKey, title: titulo(primerMensaje) },
    select: { id: true },
  });
  return nueva.id;
}

/** Añade un mensaje. Silencioso ante fallos: no puede tumbar una respuesta. */
export async function guardarMensaje(
  conversationId: string | null,
  role: "user" | "assistant",
  content: string,
  proactive = false,
): Promise<void> {
  if (!conversationId || !content.trim()) return;
  try {
    await prisma.$transaction([
      prisma.message.create({
        data: { conversationId, role, content, proactive },
      }),
      // Mueve la conversación arriba en la lista del usuario.
      prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
  } catch {
    /* el historial nunca rompe el chat */
  }
}

/** Los mensajes de una conversación, si es de ese usuario. */
export async function leerConversacion(
  appId: string,
  userKey: string,
  conversationId: string,
): Promise<MensajeGuardado[] | null> {
  const conv = await prisma.conversation.findFirst({
    where: { id: conversationId, appId, userKey },
    select: {
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          content: true,
          proactive: true,
          createdAt: true,
        },
      },
    },
  });
  if (!conv) return null;
  return conv.messages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
    proactive: m.proactive,
    createdAt: m.createdAt.toISOString(),
  }));
}

/** Las conversaciones de un usuario, de la más reciente a la más antigua. */
export async function listarConversaciones(
  appId: string,
  userKey: string,
  limite = 30,
): Promise<ResumenConversacion[]> {
  if (!userKey) return [];
  const convs = await prisma.conversation.findMany({
    where: { appId, userKey },
    orderBy: { updatedAt: "desc" },
    take: limite,
    select: {
      id: true,
      title: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });
  return convs.map((c) => ({
    id: c.id,
    title: c.title,
    updatedAt: c.updatedAt.toISOString(),
    mensajes: c._count.messages,
  }));
}

/** Borra una conversación, solo si es de ese usuario. */
export async function borrarConversacion(
  appId: string,
  userKey: string,
  conversationId: string,
): Promise<boolean> {
  const r = await prisma.conversation.deleteMany({
    where: { id: conversationId, appId, userKey },
  });
  return r.count > 0;
}

/**
 * Recupera los últimos mensajes para dárselos al modelo como contexto.
 *
 * Se limita a `MAX_CONTEXTO` porque cada mensaje recuperado son tokens que se
 * pagan en CADA respuesta siguiente. Una conversación de 200 mensajes saldría
 * carísima y además la mayoría de modelos se pierden.
 */
export async function contextoPrevio(
  conversationId: string | null,
): Promise<{ role: "user" | "assistant"; content: string }[]> {
  if (!conversationId) return [];
  const msgs = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: MAX_CONTEXTO,
    select: { role: true, content: true },
  });
  return msgs
    .reverse()
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
}

/**
 * Borra lo que ya pasó del plazo de retención de cada app.
 *
 * Se llama de forma oportunista al escribir, no con un cron: así no hace falta
 * montar un proceso aparte y el gateway sigue siendo un único servicio.
 */
export async function limpiarCaducadas(app: {
  id: string;
  historyDays: number;
}): Promise<number> {
  if (app.historyDays <= 0) return 0;
  const limite = new Date(Date.now() - app.historyDays * 86_400_000);
  const r = await prisma.conversation.deleteMany({
    where: { appId: app.id, updatedAt: { lt: limite } },
  });
  return r.count;
}

/** Borra TODO el historial de una app (botón del panel). */
export async function borrarTodo(appId: string): Promise<number> {
  const r = await prisma.conversation.deleteMany({ where: { appId } });
  return r.count;
}
