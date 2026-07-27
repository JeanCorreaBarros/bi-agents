/**
 * Autenticación del panel admin.
 *
 * La contraseña puede venir de dos sitios:
 *   1. La tabla `AdminSettings` (hash scrypt) — cuando el admin la cambia
 *      desde su perfil.
 *   2. `ADMIN_PASSWORD` del entorno — respaldo inicial, antes de que se
 *      configure nada.
 *
 * La sesión es una cookie httpOnly con un token derivado (HMAC) del hash
 * activo: al cambiar la contraseña, las sesiones abiertas dejan de valer.
 */

import crypto from "crypto";
import type { NextRequest } from "next/server";
import { prisma } from "./db";

export const ADMIN_COOKIE = "admin_session";

/* ---------- hash de contraseñas (scrypt) ---------- */

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(plain, salt, 32);
  return `scrypt$${salt.toString("base64")}$${derived.toString("base64")}`;
}

function verifyHash(plain: string, stored: string): boolean {
  const [alg, saltB64, hashB64] = stored.split("$");
  if (alg !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const derived = crypto.scryptSync(plain, Buffer.from(saltB64, "base64"), expected.length);
  return crypto.timingSafeEqual(expected, derived);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/* ---------- credencial activa ---------- */

type Credencial = { hash: string | null; envPassword: string | null };

async function credencialActiva(): Promise<Credencial> {
  const settings = await prisma.adminSettings
    .findUnique({ where: { id: "singleton" } })
    .catch(() => null);

  if (settings?.passwordHash) {
    return { hash: settings.passwordHash, envPassword: null };
  }
  return { hash: null, envPassword: process.env.ADMIN_PASSWORD ?? null };
}

/** ¿Coincide la contraseña introducida con la activa? */
export async function verifyPassword(input: string): Promise<boolean> {
  if (!input) return false;
  const cred = await credencialActiva();

  if (cred.hash) return verifyHash(input, cred.hash);
  if (cred.envPassword) return timingSafeEqualStr(input, cred.envPassword);
  return false; // sin contraseña configurada: nadie entra
}

/**
 * Token de sesión: deriva del hash activo, así cambiar la contraseña
 * invalida las sesiones existentes.
 */
export async function sessionToken(): Promise<string> {
  const secret = process.env.ENCRYPTION_KEY ?? "fallback-secret";
  const cred = await credencialActiva();
  const base = cred.hash ?? cred.envPassword ?? "sin-configurar";
  return crypto.createHmac("sha256", secret).update("admin:" + base).digest("hex");
}

/* ---------- comprobación de sesión ---------- */

export async function isAuthed(req: NextRequest): Promise<boolean> {
  const val = req.cookies.get(ADMIN_COOKIE)?.value;
  if (!val) return false;
  return timingSafeEqualStr(val, await sessionToken());
}

/** Misma comprobación, para Server Components (que no reciben `req`). */
export async function isAuthedServer(): Promise<boolean> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const val = store.get(ADMIN_COOKIE)?.value;
  if (!val) return false;
  return timingSafeEqualStr(val, await sessionToken());
}

/* ---------- perfil ---------- */

export async function getProfile() {
  const s = await prisma.adminSettings
    .findUnique({ where: { id: "singleton" } })
    .catch(() => null);
  return {
    name: s?.name ?? "Administrador",
    email: s?.email ?? "",
    /** true = la contraseña ya no depende del archivo .env */
    passwordSet: Boolean(s?.passwordHash),
    /** Orden personalizado de las tarjetas del panel. */
    panelOrder: (s?.panelOrder ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  };
}
