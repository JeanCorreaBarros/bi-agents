/**
 * API compatible con OpenAI (F10).
 *
 *   POST /v1/chat/completions
 *   Authorization: Bearer agk_...
 *
 * Sirve para que otra app use TU agente desde su propio frontend. Como habla
 * el mismo protocolo que OpenAI, cualquier cliente que ya lo soporte —la
 * librería oficial, LibreChat, n8n, LangChain— funciona cambiando solo la URL
 * base y la clave. No hay que escribir integración.
 *
 * Lo que NO se hereda del cliente, a propósito:
 *
 *   - `model`: se ignora. El modelo lo decides tú en el panel. Si el cliente
 *     pudiera elegirlo, podría apuntar al más caro y disparar tu factura.
 *   - `temperature`, `max_tokens`: lo mismo. Son tus parámetros.
 *
 * Se acepta que vengan (para no romper clientes que siempre los mandan), pero
 * se descartan. La respuesta informa del modelo que se usó de verdad.
 */

import { appPorClaveApi, claveDePeticion } from "@/lib/api-keys";
import { ejecutarChat } from "@/lib/chat-core";
import { log, nuevaTraza } from "@/lib/log";
import { checkRateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

type Mensaje = { role: string; content: unknown };

/** Error con la forma que esperan los clientes de OpenAI. */
function errorOpenAI(mensaje: string, tipo: string, status: number) {
  return Response.json(
    { error: { message: mensaje, type: tipo, param: null, code: null } },
    { status },
  );
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(req: Request) {
  const traza = nuevaTraza();

  const app = await appPorClaveApi(claveDePeticion(req));
  if (!app) {
    return errorOpenAI(
      "Clave de API inválida, revocada o de un agente desactivado.",
      "invalid_request_error",
      401,
    );
  }

  // Mismo cupo que el chat normal: la API no es una puerta trasera al gasto.
  const rl = checkRateLimit(`api:${app.id}`, app.rateLimitPerMin);
  if (!rl.allowed) {
    return Response.json(
      {
        error: {
          message: `Demasiadas peticiones. Reintenta en ${rl.retryAfter}s.`,
          type: "rate_limit_error",
        },
      },
      { status: 429, headers: { ...CORS, "Retry-After": String(rl.retryAfter) } },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    messages?: Mensaje[];
    stream?: boolean;
    user?: string;
  } | null;

  if (!body?.messages?.length) {
    return errorOpenAI("Falta 'messages'.", "invalid_request_error", 400);
  }

  // `user` es el campo estándar de OpenAI para identificar al usuario final.
  // Se aprovecha para el historial: cada usuario del cliente recupera el suyo.
  const userKey = String(body.user ?? "").trim().slice(0, 200);

  const r = await ejecutarChat({
    app,
    messages: body.messages,
    userKey,
    traza,
  });

  if (!r.ok) {
    // Un rechazo de moderación no es un error del cliente: se devuelve como
    // una respuesta normal del asistente, que es lo que espera su interfaz.
    if (r.status === 200) {
      return body.stream
        ? respuestaSSE(textoFijo(r.mensaje), app.model, traza)
        : respuestaJSON(r.mensaje, app.model, traza);
    }
    return errorOpenAI(r.mensaje, "invalid_request_error", r.status);
  }

  log.info("api_chat", { traza, app: app.slug, stream: Boolean(body.stream) });

  return body.stream
    ? respuestaSSE(r.stream, r.model, traza)
    : respuestaJSON(await leerTodo(r.stream), r.model, traza);
}

/* ==========================================================================
   Formatos de respuesta
   ========================================================================== */

const idDe = (traza: string) => `chatcmpl-${traza}`;
const ahora = () => Math.floor(Date.now() / 1000);

async function leerTodo(s: ReadableStream<Uint8Array>): Promise<string> {
  const dec = new TextDecoder();
  const r = s.getReader();
  let out = "";
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    out += dec.decode(value, { stream: true });
  }
  return out;
}

/** Un stream de un solo trozo, para los mensajes de moderación. */
function textoFijo(t: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode(t));
      c.close();
    },
  });
}

/** Respuesta de una sola pieza. */
function respuestaJSON(texto: string, model: string, traza: string) {
  return Response.json(
    {
      id: idDe(traza),
      object: "chat.completion",
      created: ahora(),
      model,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: texto },
          finish_reason: "stop",
        },
      ],
      // El desglose real de tokens vive en tu panel; aquí se informa 0 en vez
      // de inventar cifras que el cliente podría creerse.
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    },
    { headers: CORS },
  );
}

/** Respuesta en streaming, con el formato de eventos de OpenAI. */
function respuestaSSE(
  fuente: ReadableStream<Uint8Array>,
  model: string,
  traza: string,
) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const id = idDe(traza);
  const creado = ahora();

  const trozo = (delta: Record<string, unknown>, fin: string | null) =>
    enc.encode(
      `data: ${JSON.stringify({
        id,
        object: "chat.completion.chunk",
        created: creado,
        model,
        choices: [{ index: 0, delta, finish_reason: fin }],
      })}\n\n`,
    );

  const salida = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Primer evento con el rol, como hace OpenAI.
      controller.enqueue(trozo({ role: "assistant" }, null));
      const lector = fuente.getReader();
      try {
        for (;;) {
          const { done, value } = await lector.read();
          if (done) break;
          const texto = dec.decode(value, { stream: true });
          if (texto) controller.enqueue(trozo({ content: texto }, null));
        }
      } finally {
        controller.enqueue(trozo({}, "stop"));
        // Marca de fin del protocolo: sin esto, los clientes se quedan
        // esperando indefinidamente.
        controller.enqueue(enc.encode("data: [DONE]\n\n"));
        controller.close();
      }
    },
  });

  return new Response(salida, {
    headers: {
      ...CORS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
