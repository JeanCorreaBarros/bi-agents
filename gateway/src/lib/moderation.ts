/**
 * Moderación de entrada y salida (F6).
 *
 * Tres filtros, del más barato al más caro:
 *
 *   1. Longitud — corta pegotes enormes antes de pagar tokens por ellos.
 *   2. Lista propia — términos que TÚ decides bloquear para tu negocio
 *      (nombres de competencia, temas que no quieres tocar…).
 *   3. API de moderación de OpenAI — gratuita, detecta contenido dañino de
 *      verdad. Se puede usar aunque el agente hable con Claude, siempre que la
 *      app tenga una clave de OpenAI guardada.
 *
 * Los dos primeros no cuestan nada ni añaden latencia. El tercero es una
 * llamada HTTP, así que solo se hace si está activado.
 *
 * Criterio de diseño: ante la duda, DEJAR PASAR. Un filtro que se cae no puede
 * dejar el chat inutilizable, así que si la API de moderación falla se registra
 * el problema y la conversación sigue.
 */

import type { AppWithKeys } from "./apps";
import { log } from "./log";

const MODERACION_URL = "https://api.openai.com/v1/moderations";
const MODERACION_MODELO = "omni-moderation-latest";
const MODERACION_TIMEOUT_MS = 4_000;

export type Veredicto = {
  permitido: boolean;
  /** Por qué se bloqueó (para el log, no para el usuario). */
  motivo?: string;
  /** Lo que se le dice al usuario. */
  mensaje?: string;
};

const OK: Veredicto = { permitido: true };

/** Convierte la lista del panel (una por línea) en términos limpios. */
function terminos(lista: string | null): string[] {
  if (!lista) return [];
  return lista
    .split(/[\n,]/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Comprueba la lista propia. Se busca como palabra suelta, no como subcadena:
 * si bloqueas "sexo" no queremos cazar "sexológico"... pero sobre todo no
 * queremos que "ano" bloquee "planos", que en tu app de planimetría sería un
 * desastre.
 */
function chocaConLista(texto: string, lista: string[]): string | null {
  const bajo = texto.toLowerCase();
  for (const t of lista) {
    // Se escapan los caracteres especiales: la lista la escribe una persona,
    // no es una expresión regular.
    const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^\\p{L}\\p{N}])${esc}([^\\p{L}\\p{N}]|$)`, "iu").test(bajo)) {
      return t;
    }
  }
  return null;
}

/** Llama a la API gratuita de OpenAI. Si falla, deja pasar. */
async function moderacionOpenAI(
  texto: string,
  apiKey: string,
  traza: string,
): Promise<{ marcado: boolean; categorias: string[] } | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), MODERACION_TIMEOUT_MS);
  try {
    const res = await fetch(MODERACION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: MODERACION_MODELO, input: texto }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      log.warn("moderacion_error", { traza, status: res.status });
      return null;
    }
    const d = (await res.json()) as {
      results?: { flagged?: boolean; categories?: Record<string, boolean> }[];
    };
    const r = d.results?.[0];
    if (!r) return null;
    return {
      marcado: Boolean(r.flagged),
      categorias: Object.entries(r.categories ?? {})
        .filter(([, v]) => v)
        .map(([k]) => k),
    };
  } catch (e) {
    log.warn("moderacion_error", {
      traza,
      motivo: e instanceof Error ? e.name : "desconocido",
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Revisa lo que escribe el usuario ANTES de gastar tokens.
 * `apiKeyOpenAI` es la clave de OpenAI de la app, o null si no tiene.
 */
export async function revisarEntrada(
  app: AppWithKeys,
  texto: string,
  apiKeyOpenAI: string | null,
  traza: string,
): Promise<Veredicto> {
  // 1. longitud
  if (app.moderationMaxChars > 0 && texto.length > app.moderationMaxChars) {
    return {
      permitido: false,
      motivo: `longitud ${texto.length} > ${app.moderationMaxChars}`,
      mensaje: `Ese mensaje es demasiado largo (máximo ${app.moderationMaxChars} caracteres). ¿Puedes resumirlo?`,
    };
  }

  // 2. lista propia
  const choque = chocaConLista(texto, terminos(app.moderationBlocklist));
  if (choque) {
    return {
      permitido: false,
      motivo: `lista propia: "${choque}"`,
      mensaje: "No puedo ayudarte con eso. ¿Hay algo más en lo que sí pueda?",
    };
  }

  // 3. moderación de OpenAI
  if (app.moderation && apiKeyOpenAI) {
    const r = await moderacionOpenAI(texto, apiKeyOpenAI, traza);
    if (r?.marcado) {
      return {
        permitido: false,
        motivo: `openai: ${r.categorias.join(", ")}`,
        mensaje: "No puedo ayudarte con eso.",
      };
    }
  }

  return OK;
}

/**
 * Revisa la respuesta del modelo. Aquí la lista propia SÍ importa: es lo que
 * evita que el agente mencione a la competencia o temas que no quieres.
 *
 * Se revisa al final, con el texto completo: filtrar mientras se transmite
 * obligaría a retener la respuesta y se perdería el efecto de escritura.
 */
export async function revisarSalida(
  app: AppWithKeys,
  texto: string,
  apiKeyOpenAI: string | null,
  traza: string,
): Promise<Veredicto> {
  const choque = chocaConLista(texto, terminos(app.moderationBlocklist));
  if (choque) {
    return {
      permitido: false,
      motivo: `lista propia en la salida: "${choque}"`,
      mensaje: "Prefiero no responder a eso.",
    };
  }

  if (app.moderation && apiKeyOpenAI) {
    const r = await moderacionOpenAI(texto, apiKeyOpenAI, traza);
    if (r?.marcado) {
      return {
        permitido: false,
        motivo: `openai en la salida: ${r.categorias.join(", ")}`,
        mensaje: "Prefiero no responder a eso.",
      };
    }
  }

  return OK;
}

/** Saca el texto plano del último mensaje del usuario, sea cual sea su forma. */
export function textoDelUltimoMensaje(messages: unknown[]): string {
  const ultimo = messages[messages.length - 1] as
    | { role?: string; content?: unknown }
    | undefined;
  if (!ultimo || ultimo.role !== "user") return "";
  if (typeof ultimo.content === "string") return ultimo.content;
  if (Array.isArray(ultimo.content)) {
    return ultimo.content
      .filter(
        (p): p is { type: "text"; text: string } =>
          typeof p === "object" &&
          p !== null &&
          (p as { type?: string }).type === "text",
      )
      .map((p) => p.text)
      .join("\n");
  }
  return "";
}
