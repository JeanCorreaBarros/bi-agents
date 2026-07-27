/**
 * Control de orígenes por app.
 *
 * Cada app puede declarar desde qué dominios se le puede llamar. Si la lista
 * está vacía, no se restringe (útil en desarrollo y para llamadas
 * servidor-a-servidor, que no envían cabecera `Origin`).
 */

/** Convierte el texto guardado ("https://a.com, https://b.com") en lista. */
export function parseOrigins(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

/**
 * ¿Se permite esta petición?
 *
 * Las llamadas desde un servidor no traen `Origin`, así que se aceptan: la
 * autenticación real es el `appToken`. Esta comprobación protege contra que
 * una web ajena use el token desde el navegador de un usuario.
 */
export function isOriginAllowed(
  req: Request,
  allowedRaw: string | null | undefined,
): boolean {
  const allowed = parseOrigins(allowedRaw);
  if (allowed.length === 0) return true; // sin restricción configurada

  const origin = req.headers.get("origin");
  if (!origin) return true; // petición servidor-a-servidor

  return allowed.includes(origin.replace(/\/$/, ""));
}

/** Cabeceras CORS para un origen concreto (si está permitido). */
export function corsHeaders(
  req: Request,
  allowedRaw: string | null | undefined,
): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin) return {};
  if (!isOriginAllowed(req, allowedRaw)) return {};

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type, x-app-token",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
}

export function forbiddenOrigin(): Response {
  return new Response("Origen no permitido para esta app", { status: 403 });
}
