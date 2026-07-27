import { getAppBySlug } from "@/lib/apps";
import {
  GET as chatGET,
  POST as chatPOST,
  DELETE as chatDELETE,
} from "../chat/route";

/**
 * Proxy DEMO interno (solo para la página /demo del gateway).
 *
 * Hace exactamente lo que haría el proxy de una app tuya: resuelve de quién es
 * la petición y añade las dos cabeceras que el gateway espera.
 *
 *   x-app-token → qué agente          (secreto, vive en el servidor)
 *   x-user-key  → quién está hablando (lo pone el servidor, NUNCA el navegador)
 *
 * Antes esta ruta reimplementaba el chat por su cuenta y se fue quedando atrás:
 * no tenía MCP, ni moderación, ni respaldo, ni historial. Ahora reenvía a la
 * ruta real, así que la demo prueba el mismo camino que tus apps.
 *
 * Copia este archivo como plantilla para tu proxy, cambiando `getAppBySlug`
 * por tu appToken de entorno y `user` por el id de tu usuario logueado.
 */
export const runtime = "nodejs";

/** Igual que haría tu app: token del agente + identidad del usuario. */
async function conCabeceras(req: Request): Promise<Request | Response> {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") ?? "";
  const app = await getAppBySlug(slug);
  if (!app) return new Response(`App no encontrada: ${slug}`, { status: 404 });

  // En una app real esto sale de la sesión del usuario, no de la query.
  const userKey = url.searchParams.get("user") || "demo";

  const headers = new Headers(req.headers);
  headers.set("x-app-token", app.appToken);
  headers.set("x-user-key", userKey);
  // Un proxy de servidor no reenvía el Origin del navegador; si lo hiciera,
  // la lista de orígenes permitidos de la app rechazaría la propia demo.
  headers.delete("origin");
  headers.delete("referer");

  // La ruta real trabaja sin `slug`; el resto de la query se conserva.
  url.searchParams.delete("slug");
  url.searchParams.delete("user");

  return new Request(url.toString(), {
    method: req.method,
    headers,
    body: req.method === "GET" || req.method === "DELETE" ? undefined : req.body,
    // Node exige esto al reenviar un cuerpo en streaming.
    duplex: "half",
  } as RequestInit & { duplex: "half" });
}

export async function GET(req: Request) {
  const r = await conCabeceras(req);
  return r instanceof Response ? r : chatGET(r);
}

export async function POST(req: Request) {
  const r = await conCabeceras(req);
  return r instanceof Response ? r : chatPOST(r);
}

export async function DELETE(req: Request) {
  const r = await conCabeceras(req);
  return r instanceof Response ? r : chatDELETE(r);
}
