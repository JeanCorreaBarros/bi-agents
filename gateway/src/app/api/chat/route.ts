import { streamText, stepCountIs, type ModelMessage } from "ai";
import type { Provider } from "@/lib/apps";
import {
  getAppByToken,
  isAppDisabled,
  resolveApiKey,
  resolveApiKeyFor,
  buildSystem,
  buildMeta,
  sanitizeMessages,
} from "@/lib/apps";
import { getModel } from "@/lib/providers";
import { buildTools } from "@/lib/tools";
import { loadMcpTools, cerrarClientes } from "@/lib/mcp";
import { streamConRespaldo, type Intento } from "@/lib/chat-stream";
import { clasificarFallo } from "@/lib/provider-errors";
import {
  revisarEntrada,
  revisarSalida,
  textoDelUltimoMensaje,
} from "@/lib/moderation";
import { log, nuevaTraza, cronometro } from "@/lib/log";
import {
  abrirConversacion,
  guardarMensaje,
  contextoPrevio,
  leerConversacion,
  listarConversaciones,
  borrarConversacion,
  limpiarCaducadas,
  historialActivo,
} from "@/lib/history";
import { logUsage } from "@/lib/usage";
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

  return Response.json(buildMeta(app), { headers: cors });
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
  const medir = cronometro();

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

  const apiKey = resolveApiKey(app);
  if (!apiKey) {
    return new Response(
      `La app '${app.slug}' no tiene key para el proveedor '${app.provider}'.`,
      { status: 400 },
    );
  }

  const cors = corsHeaders(req, app.allowedOrigins);
  const textoPlano = {
    "Content-Type": "text/plain; charset=utf-8",
    ...cors,
  };

  // La moderación de OpenAI es gratuita y sirve aunque el agente hable con
  // Claude, siempre que la app tenga una clave de OpenAI guardada.
  const keyOpenAI = resolveApiKeyFor(app, "openai");

  // --- Moderación de entrada: antes de gastar un solo token ---
  const entrada = textoDelUltimoMensaje(messages);
  const vEntrada = await revisarEntrada(app, entrada, keyOpenAI, traza);
  if (!vEntrada.permitido) {
    log.warn("entrada_bloqueada", {
      traza,
      app: app.slug,
      motivo: vEntrada.motivo,
      ms: medir(),
    });
    // 200 con el mensaje como cuerpo: el widget lo muestra como respuesta del
    // agente, que es más útil que un error rojo.
    return new Response(vEntrada.mensaje, { headers: textoPlano });
  }

  // --- Historial (F8) ---
  //
  // Con historial activo, la BASE DE DATOS manda: el hilo se reconstruye desde
  // ella y del cuerpo solo se toma el mensaje nuevo. Si se juntaran las dos
  // listas, los mensajes de esta misma pestaña saldrían dos veces (una del
  // widget y otra del historial) y el modelo se confundiría.
  //
  // Sin historial, se usa lo que manda el widget, como hasta ahora.
  const conv = await abrirConversacion(app, userKey, conversationId ?? null, entrada);
  const previos = conv ? await contextoPrevio(conv) : [];
  await guardarMensaje(conv, "user", entrada);

  // Se conserva el último mensaje tal cual (puede llevar una imagen adjunta).
  const hilo = conv ? [...previos, messages[messages.length - 1]] : messages;
  const safeMessages = sanitizeMessages(
    app,
    hilo as typeof messages,
  ) as ModelMessage[];

  // Herramientas declaradas a mano (F2) + las que descubren los servidores
  // MCP en este mismo momento (F5). Si un servidor MCP está caído, devuelve
  // el fallo pero no impide responder.
  const restTools = buildTools(app.tools, app.toolSecret);
  const mcp = await loadMcpTools(app.mcpServers, Object.keys(restTools));
  for (const f of mcp.fallos) {
    log.warn("mcp_sin_respuesta", { traza, app: app.slug, servidor: f.name });
  }

  const tools = { ...restTools, ...mcp.tools };
  const system = buildSystem(app, context);

  /** Un intento contra un proveedor concreto. */
  const intento = (provider: string, model: string, key: string): Intento => ({
    etiqueta: `${provider}/${model}`,
    abrir: () =>
      streamText({
        model: getModel(provider as Provider, model, key),
        system,
        temperature: app.temperature,
        // Tope duro de salida. Es una red de seguridad contra respuestas
        // desbocadas; la brevedad de verdad la da el estilo en el prompt.
        ...(app.maxOutputTokens > 0
          ? { maxOutputTokens: app.maxOutputTokens }
          : {}),
        messages: safeMessages,
        tools,
        stopWhen: stepCountIs(6), // permite tool call → resultado → respuesta
        onFinish: async ({ totalUsage }) => {
          log.info("chat_ok", {
            traza,
            app: app.slug,
            proveedor: provider,
            modelo: model,
            tokens: totalUsage?.totalTokens ?? 0,
            ms: medir(),
          });
          if (!app.showUsage) return; // contador solo si está activo (dev)
          try {
            await logUsage(app.id, totalUsage);
          } catch {
            /* no romper la respuesta por un fallo de logging */
          }
        },
      }).textStream,
  });

  const intentos: Intento[] = [intento(app.provider, app.model, apiKey)];

  // Proveedor de respaldo: solo si está configurado y tiene su propia clave.
  if (app.fallbackProvider && app.fallbackModel) {
    const keyResp = resolveApiKeyFor(app, app.fallbackProvider);
    if (keyResp) {
      intentos.push(intento(app.fallbackProvider, app.fallbackModel, keyResp));
    } else {
      log.warn("respaldo_sin_clave", {
        traza,
        app: app.slug,
        proveedor: app.fallbackProvider,
      });
    }
  }

  // Filtrar la salida obliga a retenerla: no se puede quitar algo que ya se
  // envió. Solo se hace si hay algo que filtrar.
  const hayFiltroSalida =
    Boolean(app.moderationBlocklist?.trim()) || (app.moderation && !!keyOpenAI);

  const stream = streamConRespaldo({
    intentos,
    bufferizar: hayFiltroSalida,
    revisarSalida: (texto) => revisarSalida(app, texto, keyOpenAI, traza),
    esReintentable: (e) => clasificarFallo(e).reintentable,
    mensajeDeFallo: (e) => clasificarFallo(e).mensaje,
    alFallo: (etiqueta, e, quedanIntentos) => {
      const f = clasificarFallo(e);
      log.error("chat_fallo", {
        traza,
        app: app.slug,
        intento: etiqueta,
        tipo: f.tipo,
        detalle: f.detalle,
        respaldo: quedanIntentos,
        ms: medir(),
      });
    },
    alBloquearSalida: () =>
      log.warn("salida_bloqueada", { traza, app: app.slug, ms: medir() }),
    // Se guarda lo que el usuario acabó viendo, no lo que el modelo generó:
    // si la moderación cambió la respuesta, el historial debe coincidir con
    // la conversación real.
    alTextoFinal: (texto) => guardarMensaje(conv, "assistant", texto),
    // Las sesiones MCP se cierran pase lo que pase, incluso si el proveedor
    // reventó a mitad de camino.
    alTerminar: async () => {
      await cerrarClientes(mcp.clients);
      // Limpieza oportunista: así la retención se aplica sin montar un cron.
      limpiarCaducadas(app).catch(() => {});
    },
  });

  return new Response(stream, {
    headers: conv ? { ...textoPlano, "x-conversation-id": conv } : textoPlano,
  });
}
