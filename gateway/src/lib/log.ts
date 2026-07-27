/**
 * Logs estructurados (F6).
 *
 * Una línea JSON por evento, a stdout. Así cualquier recolector (Easypanel,
 * Docker, Loki…) los puede leer sin parsear texto libre.
 *
 * REGLA QUE NO SE ROMPE: aquí no entra contenido de conversaciones. Ni el
 * mensaje del usuario, ni la respuesta, ni el prompt de sistema, ni claves,
 * ni tokens de app. Solo metadatos: qué app, qué pasó, cuánto tardó, cuántos
 * tokens. Si algún día hace falta depurar contenido, que sea una decisión
 * consciente y no algo que se coló en un log.
 *
 * Para que eso no dependa de la buena memoria, `limpiar()` recorta las claves
 * prohibidas antes de imprimir.
 */

export type NivelLog = "info" | "warn" | "error";

/** Claves que nunca se imprimen, aunque alguien las pase por error. */
const PROHIBIDAS = [
  "message",
  "messages",
  "content",
  "prompt",
  "system",
  "systemprompt",
  "text",
  "key",
  "apikey",
  "token",
  "apptoken",
  "authorization",
  "auth",
  "secret",
  "toolsecret",
  "password",
  "payload",
  "context",
];

function limpiar(datos: Record<string, unknown>): Record<string, unknown> {
  const salida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(datos)) {
    if (PROHIBIDAS.includes(k.toLowerCase())) {
      salida[k] = "[omitido]";
      continue;
    }
    // Los objetos anidados no se serializan: es donde se cuela el contenido.
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      salida[k] = "[objeto]";
      continue;
    }
    salida[k] = v;
  }
  return salida;
}

function emitir(
  nivel: NivelLog,
  evento: string,
  datos: Record<string, unknown>,
) {
  const linea = JSON.stringify({
    ts: new Date().toISOString(),
    nivel,
    evento,
    ...limpiar(datos),
  });
  if (nivel === "error") console.error(linea);
  else if (nivel === "warn") console.warn(linea);
  else console.log(linea);
}

export const log = {
  info: (evento: string, datos: Record<string, unknown> = {}) =>
    emitir("info", evento, datos),
  warn: (evento: string, datos: Record<string, unknown> = {}) =>
    emitir("warn", evento, datos),
  error: (evento: string, datos: Record<string, unknown> = {}) =>
    emitir("error", evento, datos),
};

/**
 * Identificador corto para seguir una petición por los logs.
 * No es un id de sesión ni identifica al usuario: solo une las líneas de una
 * misma petición.
 */
export function nuevaTraza(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Cronómetro sencillo para medir cuánto tardó cada tramo. */
export function cronometro() {
  const inicio = Date.now();
  return () => Date.now() - inicio;
}
