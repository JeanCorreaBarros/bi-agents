import { getAppByToken, isAppDisabled } from "@/lib/apps";
import { handleEvent } from "@/lib/proactive";
import { checkRateLimit, tooManyRequests } from "@/lib/ratelimit";
import { log, nuevaTraza, cronometro } from "@/lib/log";

/**
 * Webhook de eventos (F4).
 *
 * La app avisa aquí de lo que ocurre ("el usuario dibujó un muro que cruza una
 * tubería"), y el gateway decide si amerita una recomendación proactiva.
 *
 * Auth: header `x-app-token` (el mismo token server-to-server de la app).
 * Se llama desde el SERVIDOR de la app, nunca desde el navegador.
 *
 * Body:
 *   {
 *     "type": "muro_cruza_tuberia",
 *     "payload": { ...datos del evento... },
 *     "sessionKey": "user-123"   // opcional: a qué usuario avisar
 *   }
 */
export const runtime = "nodejs";

export async function POST(req: Request) {
  const token = req.headers.get("x-app-token") ?? "";
  const app = await getAppByToken(token);
  if (!app) {
    // Un agente apagado también deja de recibir eventos.
    if (await isAppDisabled(token)) {
      return new Response("Este agente está desactivado por el administrador.", {
        status: 403,
      });
    }
    return new Response("appToken inválido o ausente", { status: 401 });
  }

  // Los eventos pueden llegar en ráfaga: se limitan con un cupo más amplio
  // que el chat, porque el filtro de reglas ya descarta la mayoría sin costo.
  const rl = checkRateLimit(
    `events:${app.id}`,
    app.rateLimitPerMin > 0 ? app.rateLimitPerMin * 4 : 0,
  );
  if (!rl.allowed) return tooManyRequests(rl.retryAfter);

  const body = await req.json().catch(() => null);
  if (!body) return new Response("Body inválido", { status: 400 });

  const type = String(body.type ?? "").trim();
  if (!type) return new Response("Falta 'type'", { status: 400 });

  const sessionKey =
    typeof body.sessionKey === "string" && body.sessionKey.trim()
      ? body.sessionKey.trim()
      : null;

  const medir = cronometro();
  const result = await handleEvent(app, type, body.payload, sessionKey);

  // Se registra el tipo de evento y el desenlace, nunca el payload: ahí es
  // donde la app manda datos de sus clientes.
  log.info("evento", {
    traza: nuevaTraza(),
    app: app.slug,
    tipo: type,
    resultado: result.outcome,
    ms: medir(),
  });

  return Response.json(result);
}
