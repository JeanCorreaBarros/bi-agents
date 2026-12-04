/**
 * Rostros de agente: las personas del elenco de Bi-Agents que se pueden
 * asignar a un agente para que el widget y la app de escritorio lo muestren
 * de cuerpo entero (en vez del orbe). Las fotos viven en public/agentes.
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

/** URL absoluta de la foto del agente, o null si no tiene rostro. */
export function fotoDeAgente(persona: string | null | undefined, base: string): string | null {
  return esRostro(persona) ? `${base}${rutaFoto(persona)}` : null;
}
