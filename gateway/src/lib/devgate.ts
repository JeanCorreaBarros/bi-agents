/**
 * Interruptor de las funciones de desarrollo.
 *
 * Las páginas `/` y `/demo` y el endpoint `/api/apps` existen para probar en
 * local. En producción no deberían estar accesibles.
 *
 * Se apagan solas cuando `NODE_ENV=production`, salvo que actives
 * explícitamente `ENABLE_DEV_PAGES=true` (útil en un entorno de pruebas
 * desplegado).
 */

/** Formas de decir "sí" que se aceptan, para no pelearse con la variable. */
const AFIRMATIVO = ["true", "1", "yes", "si", "sí", "on"];

export function devPagesEnabled(): boolean {
  const v = (process.env.ENABLE_DEV_PAGES ?? "").trim().toLowerCase();
  if (v) return AFIRMATIVO.includes(v);
  // Sin la variable: activas en desarrollo, apagadas en producción.
  return process.env.NODE_ENV !== "production";
}

export function devDisabledResponse(): Response {
  return new Response(
    "Las páginas de desarrollo están desactivadas en producción.",
    { status: 404 },
  );
}
