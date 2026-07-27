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

export function devPagesEnabled(): boolean {
  if (process.env.ENABLE_DEV_PAGES === "true") return true;
  return process.env.NODE_ENV !== "production";
}

export function devDisabledResponse(): Response {
  return new Response(
    "Las páginas de desarrollo están desactivadas en producción.",
    { status: 404 },
  );
}
