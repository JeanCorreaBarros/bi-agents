import { getAppBySlug } from "@/lib/apps";
import { handleEvent } from "@/lib/proactive";

/**
 * Disparador de eventos DEMO (solo para la página /demo).
 *
 * Simula que la app envió un evento al webhook `/api/events`, pero resuelve la
 * app por `slug` en vez de por token (vive dentro del propio gateway).
 * En apps reales se usa `/api/events` con `x-app-token`.
 */
export const runtime = "nodejs";

export async function POST(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  const app = await getAppBySlug(slug);
  if (!app) return new Response(`App no encontrada: ${slug}`, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return new Response("Body inválido", { status: 400 });

  const type = String(body.type ?? "").trim();
  if (!type) return new Response("Falta 'type'", { status: 400 });

  const sessionKey =
    typeof body.sessionKey === "string" && body.sessionKey.trim()
      ? body.sessionKey.trim()
      : null;

  const result = await handleEvent(app, type, body.payload, sessionKey);
  return Response.json(result);
}
