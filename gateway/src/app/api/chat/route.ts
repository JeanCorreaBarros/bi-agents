import { urlPublica } from "@/lib/rostros";
import type { ModelMessage } from "ai";
import { getAppByToken, isAppDisabled, buildMeta } from "@/lib/apps";
import { ejecutarChat } from "@/lib/chat-core";
import { log, nuevaTraza } from "@/lib/log";
import {
  leerConversacion,
  listarConversaciones,
  borrarConversacion,
  historialActivo,
} from "@/lib/history";
import { sseResponse } from "@/lib/sse";
import { checkRateLimit, tooManyRequests } from "@/lib/ratelimit";
import { isOriginAllowed, corsHeaders, forbiddenOrigin } from "@/lib/origins";

// Runtime de Node (no edge) para Prisma y descifrado.
export const runtime = "nodejs";

type ChatBody = {
  messages?: ModelMessage[];
  context?: unknown; // estado de sesión que envía la app (F2)
  /** Conversación que se continúa. Si falta, se abre una nueva (F8). */
  conversationId?: string;
};

/**
 * Quién está hablando, para el historial (F8).
 *
 * Viene del SERVIDOR de la app en `x-user-key`, igual que el appToken. Si lo
 * pusiera el navegador, cualquiera podría cambiarlo y leer conversaciones de
 * otra persona.
 */
const userKeyDe = (req: Request) =>
  (req.headers.get("x-user-key") ?? "").trim().slice(0, 200);

/**
 * Identidad y permisos verificados (plan de roles, F2).
 *
 * Los pone el SERVIDOR de la app host, junto al appToken:
 *   x-user-scopes → permisos planos separados por coma (`orders:view`, …)
 *   x-user-info   → JSON URI-encoded con nombre/rol para el prompt
 * Nunca vienen del navegador: el proxy de la app los calcula de su sesión.
 */
function usuarioDe(req: Request) {
  const scopes = (req.headers.get("x-user-scopes") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200);

  let info: unknown = null;
  const crudo = req.headers.get("x-user-info");
  if (crudo) {
    try {
      info = JSON.parse(decodeURIComponent(crudo).slice(0, 2000));
    } catch {
      /* cabecera malformada: se ignora, no rompe el chat */
    }
  }

  return scopes.length || info ? { scopes, info } : undefined;
}

/**
 * Instrucciones que la app host añade al prompt de esta petición.
 *
 * Igual que `x-user-scopes` y `x-user-info`: la pone el SERVIDOR de la app
 * (junto al appToken), nunca el navegador. Sirve para capacidades que la app
 * enciende y apaga sola —"puedes llevar al usuario a estas pantallas"— sin
 * que alguien tenga que ir a pegar texto a mano en el systemPrompt de aquí y
 * acordarse de quitarlo cuando apague la capacidad.
 *
 * Se acota en tamaño: es un añadido, no una vía para reemplazar el prompt
 * del agente por otro. El prompt que manda sigue siendo el configurado en
 * este panel — esto se suma al final, después de él.
 */
const instruccionesDe = (req: Request) => {
  const crudo = req.headers.get("x-app-instructions");
  if (!crudo) return undefined;
  try {
    return decodeURIComponent(crudo).slice(0, 4000).trim() || undefined;
  } catch {
    return undefined; // cabecera malformada: se ignora, no rompe el chat
  }
}

/**
 * Respuesta cuando no se resuelve la app. Distingue "token mal" de "el admin
 * apagó este agente", que si no se confunden y cuesta dar con el problema.
 */
async function sinApp(token: string): Promise<Response> {
  if (await isAppDisabled(token)) {
    return new Response(
      "Este agente está desactivado por el administrador.",
      { status: 403 },
    );
  }
  return new Response("appToken inválido o ausente", { status: 401 });
}

/** Preflight CORS para apps que llaman desde el navegador. */
export async function OPTIONS(req: Request) {
  const app = await getAppByToken(req.headers.get("x-app-token") ?? "");
  return new Response(null, {
    status: 204,
    headers: app ? corsHeaders(req, app.allowedOrigins) : {},
  });
}

/**
 * GET sirve varias cosas según la query:
 *  - `?sse=1&session=...`     → canal SSE de sugerencias proactivas (F4)
 *  - `?conversations=1`       → conversaciones de ESTE usuario (F8)
 *  - `?conversation=<id>`     → mensajes de una conversación suya (F8)
 *  - sin query                → metadatos públicos de la app, para que el
 *                               widget se auto-configure.
 */
export async function GET(req: Request) {
  const token = req.headers.get("x-app-token") ?? "";
  const app = await getAppByToken(token);
  if (!app) return sinApp(token);
  if (!isOriginAllowed(req, app.allowedOrigins)) return forbiddenOrigin();

  const url = new URL(req.url);
  const cors = corsHeaders(req, app.allowedOrigins);

  if (url.searchParams.get("sse") === "1") {
    return sseResponse(app.id, url.searchParams.get("session"));
  }

  // --- Historial (F8) ---
  const userKey = userKeyDe(req);
  const quiereLista = url.searchParams.get("conversations") === "1";
  const idConv = url.searchParams.get("conversation");

  if (quiereLista || idConv) {
    if (!historialActivo(app)) {
      return Response.json(
        { error: "El historial está desactivado para este agente." },
        { status: 409, headers: cors },
      );
    }
    if (!userKey) {
      return Response.json(
        { error: "Falta la cabecera x-user-key." },
        { status: 400, headers: cors },
      );
    }
    if (quiereLista) {
      return Response.json(
        { conversaciones: await listarConversaciones(app.id, userKey) },
        { headers: cors },
      );
    }
    const mensajes = await leerConversacion(app.id, userKey, idConv!);
    // Si no es suya, se responde igual que si no existiera: no se confirma
    // que esa conversación exista en otra cuenta.
    if (!mensajes) {
      return Response.json(
        { error: "Conversación no encontrada." },
        { status: 404, headers: cors },
      );
    }
    return Response.json({ mensajes }, { headers: cors });
  }

  return Response.json(buildMeta(app, urlPublica(req)), { headers: cors });
}

/** DELETE `?conversation=<id>` — el usuario borra una conversación suya (F8). */
export async function DELETE(req: Request) {
  const token = req.headers.get("x-app-token") ?? "";
  const app = await getAppByToken(token);
  if (!app) return sinApp(token);
  if (!isOriginAllowed(req, app.allowedOrigins)) return forbiddenOrigin();

  const cors = corsHeaders(req, app.allowedOrigins);
  const userKey = userKeyDe(req);
  const id = new URL(req.url).searchParams.get("conversation");

  if (!userKey || !id) {
    return Response.json(
      { error: "Faltan x-user-key o ?conversation=" },
      { status: 400, headers: cors },
    );
  }

  const borrada = await borrarConversacion(app.id, userKey, id);
  log.info("historial_borrado", { traza: nuevaTraza(), app: app.slug, borrada });
  return Response.json({ ok: borrada }, { headers: cors });
}

export async function POST(req: Request) {
  const traza = nuevaTraza();

  // Auth: la app se identifica por su appToken (server-to-server).
  const token = req.headers.get("x-app-token") ?? "";
  const app = await getAppByToken(token);
  if (!app) return sinApp(token);
  if (!isOriginAllowed(req, app.allowedOrigins)) return forbiddenOrigin();

  // Límite de peticiones: protege la factura ante bucles o abuso.
  const rl = checkRateLimit(`chat:${app.id}`, app.rateLimitPerMin);
  if (!rl.allowed) return tooManyRequests(rl.retryAfter);

  const { messages, context, conversationId }: ChatBody = await req.json();
  if (!messages?.length) {
    return new Response("Falta 'messages'", { status: 400 });
  }
  const userKey = userKeyDe(req);

  // Límite POR USUARIO (F5): un usuario desbocado no puede comerse el cupo
  // de la app entera. Solo aplica si la app manda identidad.
  if (userKey && app.rateLimitPerUserMin > 0) {
    const rlu = checkRateLimit(
      `chat:${app.id}:${userKey}`,
      app.rateLimitPerUserMin,
    );
    if (!rlu.allowed) return tooManyRequests(rlu.retryAfter);
  }

  const cors = corsHeaders(req, app.allowedOrigins);
  const textoPlano = {
    "Content-Type": "text/plain; charset=utf-8",
    ...cors,
  };

  // Todo el trabajo lo hace el motor compartido (moderación, herramientas,
  // MCP, respaldo, historial). Aquí solo se decide cómo se envuelve.
  const r = await ejecutarChat({
    app,
    messages,
    context,
    userKey,
    usuario: usuarioDe(req),
    instruccionesApp: instruccionesDe(req),
    conversationId,
    traza,
  });

  if (!r.ok) {
    // La moderación devuelve 200 con el texto dentro: el widget lo muestra
    // como respuesta del agente, que es más útil que un error rojo.
    return new Response(r.mensaje, {
      status: r.status,
      headers: r.status === 200 ? textoPlano : cors,
    });
  }

  return new Response(r.stream, {
    headers: r.conversationId
      ? { ...textoPlano, "x-conversation-id": r.conversationId }
      : textoPlano,
  });
}

