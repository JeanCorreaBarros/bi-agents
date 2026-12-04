/**
 * Autenticación del panel admin.
 *
 * Hay usuarios de verdad (tabla `AdminUser`): cada persona entra con su
 * usuario y su contraseña, y así se sabe quién hizo qué.
 *
 * MIENTRAS NO EXISTA NINGÚN USUARIO se sigue aceptando la contraseña suelta
 * de antes (`AdminSettings.passwordHash` o `ADMIN_PASSWORD` del entorno). Sin
 * esa puerta, actualizar el gateway dejaría al administrador fuera de su
 * propio panel, sin forma de entrar a crear el primer usuario.
 *
 * La sesión es una cookie httpOnly con `<id>.<firma>`. La firma deriva de la
 * contraseña del usuario, así que cambiarla invalida sus sesiones abiertas
 * — y solo las suyas.
 */

import crypto from "crypto";
import type { NextRequest } from "next/server";
import { prisma } from "./db";
import { EMPRESA_PRINCIPAL, asegurarPlataforma } from "./empresas";

export const ADMIN_COOKIE = "admin_session";

/** Identificador de la sesión heredada (contraseña única, sin usuarios). */
const LEGADO = "legacy";

export type RolAdmin = "owner" | "admin" | "viewer";

export type SesionAdmin = {
  id: string;
  username: string;
  name: string;
  role: RolAdmin;
  /** true = entró con la contraseña de antes, sin usuario propio. */
  legado: boolean;
  /** Empresa de la sesión: la frontera de todo lo que puede ver y tocar. */
  empresaId: string;
};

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
  const derived = crypto.scryptSync(
    plain,
    Buffer.from(saltB64, "base64"),
    expected.length,
  );
  return crypto.timingSafeEqual(expected, derived);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

const secreto = () => process.env.ENCRYPTION_KEY ?? "fallback-secret";

/** Firma de una sesión: ata la cookie a la contraseña con la que se abrió. */
function firmar(id: string, base: string): string {
  return crypto
    .createHmac("sha256", secreto())
    .update(`${id}:${base}`)
    .digest("hex");
}

/* ---------- credencial heredada (sin usuarios todavía) ---------- */

async function credencialLegado(): Promise<string | null> {
  const settings = await prisma.adminSettings
    .findUnique({ where: { id: EMPRESA_PRINCIPAL } })
    .catch(() => null);
  if (settings?.passwordHash) return settings.passwordHash;
  const env = process.env.ADMIN_PASSWORD;
  return env ? `env:${env}` : null;
}

/**
 * Duración de la cookie de sesión, en horas (Configuración → Gateway), de la
 * empresa indicada. Si no se ha configurado nada, las 8 horas de siempre.
 */
export async function horasDeSesion(empresaId: string = EMPRESA_PRINCIPAL): Promise<number> {
  const s = await prisma.adminSettings
    .findUnique({ where: { id: empresaId }, select: { sessionHours: true } })
    .catch(() => null);
  return s?.sessionHours ?? 8;
}

/**
 * ¿Tiene la empresa PRINCIPAL usuarios activos? Si no, su dueño entra con la
 * contraseña de antes (ADMIN_PASSWORD).
 *
 * Solo cuenta la principal: que otra empresa se registre no puede cerrarle
 * la puerta al dueño de la plataforma en una instalación recién montada.
 */
export async function hayUsuarios(): Promise<boolean> {
  const n = await prisma.adminUser
    .count({ where: { active: true, empresaId: EMPRESA_PRINCIPAL } })
    .catch(() => 0);
  return n > 0;
}

function sesionLegado(username = "admin"): SesionAdmin {
  return {
    id: LEGADO,
    username,
    name: "Administrador",
    role: "owner",
    legado: true,
    empresaId: EMPRESA_PRINCIPAL,
  };
}

/* ---------- entrar ---------- */

export type ResultadoAcceso =
  | { ok: true; sesion: SesionAdmin }
  | { ok: false; motivo: "credenciales" | "suspendida" };

/**
 * Comprueba usuario y contraseña.
 *
 * Primero busca el usuario. Si no cuadra y la empresa principal aún no tiene
 * usuarios, prueba la contraseña heredada (el nombre da igual): así el primer
 * acceso tras desplegar sigue siendo posible.
 */
export async function verificarAcceso(
  username: string,
  password: string,
): Promise<ResultadoAcceso> {
  const malas = { ok: false, motivo: "credenciales" } as const;
  if (!password) return malas;
  await asegurarPlataforma();

  const user = username.trim()
    ? await prisma.adminUser.findUnique({
        where: { username: username.trim().toLowerCase() },
        include: { empresa: { select: { estado: true } } },
      })
    : null;

  if (user && user.active && verifyHash(password, user.passwordHash)) {
    if (user.empresa?.estado !== "activa") return { ok: false, motivo: "suspendida" };
    await prisma.adminUser
      .update({ where: { id: user.id }, data: { lastLogin: new Date() } })
      .catch(() => {});
    return {
      ok: true,
      sesion: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role as RolAdmin,
        legado: false,
        empresaId: user.empresaId ?? EMPRESA_PRINCIPAL,
      },
    };
  }

  // Mismo trato a "no existe" y "contraseña mala": no se confirma qué
  // usuarios hay probando nombres.
  if (await hayUsuarios()) return malas;
  const base = await credencialLegado();
  if (!base) return malas;
  const ok = base.startsWith("env:")
    ? timingSafeEqualStr(password, base.slice(4))
    : verifyHash(password, base);
  return ok ? { ok: true, sesion: sesionLegado(username.trim() || "admin") } : malas;
}

/** Valor de la cookie para una sesión ya verificada. */
export async function cookieDeSesion(sesion: SesionAdmin): Promise<string> {
  if (sesion.legado) {
    const base = (await credencialLegado()) ?? "sin-configurar";
    return `${LEGADO}.${firmar(LEGADO, base)}`;
  }
  const user = await prisma.adminUser.findUnique({
    where: { id: sesion.id },
    select: { passwordHash: true },
  });
  return `${sesion.id}.${firmar(sesion.id, user?.passwordHash ?? "")}`;
}

/* ---------- comprobación de sesión ---------- */

async function sesionDeCookie(valor: string | undefined): Promise<SesionAdmin | null> {
  if (!valor) return null;
  await asegurarPlataforma().catch(() => {});
  const corte = valor.lastIndexOf(".");
  if (corte < 1) return null;
  const id = valor.slice(0, corte);
  const firma = valor.slice(corte + 1);

  if (id === LEGADO) {
    // La puerta heredada se cierra en cuanto existe el primer usuario: si no,
    // una cookie vieja seguiría entrando con la contraseña compartida.
    if (await hayUsuarios()) return null;
    const base = (await credencialLegado()) ?? "sin-configurar";
    if (!timingSafeEqualStr(firma, firmar(LEGADO, base))) return null;
    return sesionLegado();
  }

  const user = await prisma.adminUser
    .findUnique({ where: { id }, include: { empresa: { select: { estado: true } } } })
    .catch(() => null);
  if (!user || !user.active) return null;
  // Empresa suspendida desde /master: fuera, aunque la cookie siga viva.
  if (user.empresa && user.empresa.estado !== "activa") return null;
  if (!timingSafeEqualStr(firma, firmar(user.id, user.passwordHash))) return null;

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role as RolAdmin,
    legado: false,
    empresaId: user.empresaId ?? EMPRESA_PRINCIPAL,
  };
}

/** Sesión actual a partir de la petición, o null. */
export async function sesionActual(
  req: NextRequest,
): Promise<SesionAdmin | null> {
  return sesionDeCookie(req.cookies.get(ADMIN_COOKIE)?.value);
}

export async function isAuthed(req: NextRequest): Promise<boolean> {
  return (await sesionActual(req)) !== null;
}

/** Misma comprobación, para Server Components (que no reciben `req`). */
export async function isAuthedServer(): Promise<boolean> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return (await sesionDeCookie(store.get(ADMIN_COOKIE)?.value)) !== null;
}

/** Sesión actual en Server Components. */
export async function sesionActualServer(): Promise<SesionAdmin | null> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return sesionDeCookie(store.get(ADMIN_COOKIE)?.value);
}

/**
 * Guardia para lo que solo puede hacer quien manda (crear usuarios, borrar
 * agentes…). Devuelve la sesión si puede, o null si no.
 */
export async function requiereOwner(
  req: NextRequest,
): Promise<SesionAdmin | null> {
  const s = await sesionActual(req);
  return s && s.role === "owner" ? s : null;
}

/* ---------- compatibilidad ---------- */

/**
 * Comprueba solo la contraseña del usuario en sesión. La usa el cambio de
 * contraseña desde el perfil, que exige la actual aunque ya haya sesión.
 */
export async function verifyPassword(
  input: string,
  sesion?: SesionAdmin | null,
): Promise<boolean> {
  if (!input) return false;

  if (sesion && !sesion.legado) {
    const user = await prisma.adminUser.findUnique({
      where: { id: sesion.id },
      select: { passwordHash: true },
    });
    return user ? verifyHash(input, user.passwordHash) : false;
  }

  const base = await credencialLegado();
  if (!base) return false;
  return base.startsWith("env:")
    ? timingSafeEqualStr(input, base.slice(4))
    : verifyHash(input, base);
}

/* ---------- perfil ---------- */

export async function getProfile(sesion?: SesionAdmin | null) {
  const s = await prisma.adminSettings
    .findUnique({ where: { id: sesion?.empresaId ?? EMPRESA_PRINCIPAL } })
    .catch(() => null);

  return {
    // En modo heredado la sesión no lleva nombre propio: `sesionDeCookie`
    // devuelve "Administrador" fijo. Si ese valor se lee antes que el de los
    // ajustes, el nombre editado se guarda pero nunca se ve.
    name:
      (sesion?.legado ? s?.name : sesion?.name) ?? s?.name ?? "Administrador",
    email: s?.email ?? "",
    username: sesion?.username ?? "",
    role: sesion?.role ?? "owner",
    /** true = todavía se entra con la contraseña única de antes. */
    modoLegado: sesion?.legado ?? true,
    /** true = la contraseña ya no depende del archivo .env */
    // Un usuario con cuenta propia siempre tiene su contraseña cifrada en la base.
    passwordSet: sesion && !sesion.legado ? true : Boolean(s?.passwordHash),
    /** Orden personalizado de las tarjetas del panel. */
    panelOrder: (s?.panelOrder ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
    /** Dirección pública guardada; vacío = se deduce de la petición. */
    publicUrl: s?.publicUrl ?? "",
    /** La del entorno, para enseñarla como referencia en el panel. */
    publicUrlEntorno: process.env.GATEWAY_PUBLIC_URL?.trim() ?? "",
  };
}
