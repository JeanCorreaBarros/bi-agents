/**
 * Autenticación con Google por SERVICE ACCOUNT (F9), sin librerías de Google.
 *
 * El JSON de la cuenta de servicio se pega en el panel como cabecera del
 * servidor MCP (`x-google-sa: {...json...}`) — viaja cifrada en reposo como
 * cualquier otra cabecera de auth y llega aquí en cada petición.
 *
 * Con ese JSON se firma un JWT RS256 (crypto de Node, sin dependencias) y se
 * cambia por un access_token de Google, que se cachea hasta que caduque.
 *
 * Los documentos deben estar COMPARTIDOS con el email de la cuenta de
 * servicio (client_email) — igual que compartirías con una persona.
 */

import crypto from "crypto";

export type ServiceAccount = {
  client_email: string;
  private_key: string;
  token_uri?: string;
};

const b64url = (s: Buffer | string) =>
  Buffer.from(s).toString("base64url");

/** Firma el JWT de intercambio (RS256) con la clave privada de la cuenta. */
export function firmarJwt(sa: ServiceAccount, scope: string, ahora = Date.now()): string {
  const iat = Math.floor(ahora / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope,
      aud: sa.token_uri ?? "https://oauth2.googleapis.com/token",
      iat,
      exp: iat + 3600,
    }),
  );
  const firma = crypto
    .createSign("RSA-SHA256")
    .update(`${header}.${claims}`)
    .sign(sa.private_key);
  return `${header}.${claims}.${b64url(firma)}`;
}

/** Parsea el JSON de la cabecera. Lanza con mensaje claro si está mal. */
export function parseServiceAccount(raw: string): ServiceAccount {
  let sa: ServiceAccount;
  try {
    sa = JSON.parse(raw);
  } catch {
    throw new Error(
      "La cabecera x-google-sa no es JSON válido: pega el archivo de la cuenta de servicio tal cual, en una sola línea.",
    );
  }
  if (!sa.client_email || !sa.private_key) {
    throw new Error(
      "El JSON de la cuenta de servicio debe traer client_email y private_key.",
    );
  }
  return sa;
}

// Cache de tokens por cuenta: un token dura 1h, no se pide uno por llamada.
const cache = new Map<string, { token: string; expira: number }>();

export async function accessToken(
  sa: ServiceAccount,
  scope = "https://www.googleapis.com/auth/spreadsheets",
): Promise<string> {
  const clave = `${sa.client_email}|${scope}`;
  const hit = cache.get(clave);
  if (hit && hit.expira > Date.now() + 60_000) return hit.token;

  const res = await fetch(sa.token_uri ?? "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: firmarJwt(sa, scope),
    }),
  });
  if (!res.ok) {
    throw new Error(
      `Google rechazó la cuenta de servicio (${res.status}): ${(await res.text()).slice(0, 200)}`,
    );
  }
  const d = (await res.json()) as { access_token: string; expires_in?: number };
  cache.set(clave, {
    token: d.access_token,
    expira: Date.now() + (d.expires_in ?? 3600) * 1000,
  });
  return d.access_token;
}
