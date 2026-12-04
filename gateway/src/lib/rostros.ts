/**
 * Rostros de agente: las personas del elenco de Bi-Agents. Todo agente tiene
 * uno (ya no hay orbe): el panel, el widget y la app de escritorio lo
 * muestran de cuerpo entero. Las fotos viven en public/agentes.
 */

export const ROSTROS = [
  { id: "valeria", nombre: "Valeria" },
  { id: "gael", nombre: "Gael" },
  { id: "sofia", nombre: "Sofía" },
  { id: "shawn", nombre: "Shawn" },
  { id: "camila", nombre: "Camila" },
] as const;

export type RostroId = (typeof ROSTROS)[number]["id"];

export function esRostro(v: unknown): v is RostroId {
  return typeof v === "string" && ROSTROS.some((r) => r.id === v);
}

/** Rostro que se usa si un agente no tiene uno válido guardado. */
export const ROSTRO_POR_DEFECTO: RostroId = "valeria";

/** El rostro del agente, o el de por defecto: nunca se queda sin cara. */
export function rostroDe(persona: string | null | undefined): RostroId {
  return esRostro(persona) ? persona : ROSTRO_POR_DEFECTO;
}

/**
 * Rostro para un agente nuevo: el primero que todavía no usa ningún agente
 * de la empresa, para que un equipo no nazca con caras repetidas.
 */
export function rostroLibre(usados: (string | null)[]): RostroId {
  return ROSTROS.find((r) => !usados.includes(r.id))?.id ?? ROSTRO_POR_DEFECTO;
}

/** Ruta de la foto dentro del gateway. */
export const rutaFoto = (id: string) => `/agentes/${id}.webp`;

/**
 * Dirección pública del gateway deducida de la petición (detrás de un proxy
 * como Easypanel llegan x-forwarded-*). Sirve para dar URLs absolutas a
 * clientes que viven en otro dominio: el widget en la web del cliente o la
 * app de escritorio.
 */
export function urlPublica(req: Request): string {
  const host = req.headers.get("x-forwarded-host");
  const proto = req.headers.get("x-forwarded-proto");
  if (host && proto) return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
  return new URL(req.url).origin;
}

/** URL absoluta de la foto del agente (siempre tiene una). */
export function fotoDeAgente(persona: string | null | undefined, base: string): string {
  return `${base}${rutaFoto(rostroDe(persona))}`;
}
