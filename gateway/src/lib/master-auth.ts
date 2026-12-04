/**
 * Acceso del superadministrador a /master (dueño de la plataforma).
 *
 * Va APARTE del panel de empresas: otra cookie, otras credenciales, otra
 * firma. Ningún usuario de una empresa —ni siquiera el propietario de la
 * principal— entra a /master con su cuenta.
 *
 * Las credenciales viven en el entorno (Easypanel → Entorno):
 *   MASTER_USER=...
 *   MASTER_PASSWORD=...   (mínimo 12 caracteres)
 * Sin ellas /master queda cerrado. Cambiar la contraseña cierra todas las
 * sesiones abiertas, porque la firma depende de ella.
 */

import crypto from "crypto";
import type { NextRequest } from "next/server";

export const MASTER_COOKIE = "master_session";
const DURACION_MS = 8 * 60 * 60 * 1000;

function credenciales(): { user: string; pass: string } | null {
  const user = process.env.MASTER_USER?.trim() ?? "";
  const pass = process.env.MASTER_PASSWORD ?? "";
  if (!user || pass.length < 12) return null;
  return { user, pass };
}

export function masterConfigurado(): boolean {
  return credenciales() !== null;
}

function igual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function firmar(expira: number): string {
  const c = credenciales();
  if (!c) return "";
  const huella = crypto.createHash("sha256").update(c.pass).digest("hex");
  return crypto
    .createHmac("sha256", process.env.ENCRYPTION_KEY ?? "fallback-secret")
    .update(`master:${c.user}:${huella}:${expira}`)
    .digest("hex");
}

/** Intentos fallidos por IP: 10 cada 15 minutos. */
const fallos = new Map<string, number[]>();
const VENTANA = 15 * 60 * 1000;

export function bloqueado(ip: string): boolean {
  const ahora = Date.now();
  const lista = (fallos.get(ip) ?? []).filter((t) => ahora - t < VENTANA);
  fallos.set(ip, lista);
  return lista.length >= 10;
}

export function registrarFallo(ip: string) {
  fallos.set(ip, [...(fallos.get(ip) ?? []), Date.now()]);
}

export function verificarMaster(user: string, pass: string): boolean {
  const c = credenciales();
  if (!c) return false;
  // Se comparan las dos siempre, para no dar pistas por el tiempo.
  const okUser = igual(user.trim(), c.user);
  const okPass = igual(pass, c.pass);
  return okUser && okPass;
}

export function cookieMaster(): { valor: string; maxAge: number } {
  const expira = Date.now() + DURACION_MS;
  return { valor: `${expira}.${firmar(expira)}`, maxAge: DURACION_MS / 1000 };
}

export function esMaster(req: NextRequest): boolean {
  if (!masterConfigurado()) return false;
  const v = req.cookies.get(MASTER_COOKIE)?.value ?? "";
  const corte = v.indexOf(".");
  if (corte < 1) return false;
  const expira = Number(v.slice(0, corte));
  if (!Number.isFinite(expira) || expira < Date.now()) return false;
  return igual(v.slice(corte + 1), firmar(expira));
}

export function ipDe(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}
