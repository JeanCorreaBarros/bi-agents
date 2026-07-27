/**
 * Traduce los fallos del proveedor (OpenAI / Anthropic) a algo accionable.
 *
 * Antes, si OpenAI devolvía 429 el chat se rompía sin decir nada y había que
 * mirar la consola del servidor para enterarse. Aquí se clasifica el error una
 * sola vez y se decide tres cosas:
 *
 *   - qué ve el usuario final (en español, sin tecnicismos ni datos internos)
 *   - qué código HTTP devolvemos
 *   - si tiene sentido reintentar con el otro proveedor (fallback)
 *
 * Importante: el mensaje del proveedor NUNCA se le muestra al usuario final,
 * porque puede incluir fragmentos del prompt o de la organización. Va al log.
 */

import { APICallError, RetryError, NoSuchModelError, LoadAPIKeyError } from "ai";

export type TipoFallo =
  | "sin_clave" // la clave falta o el proveedor la rechaza
  | "cuota" // 429: rate limit o saldo agotado
  | "modelo" // el modelo no existe o no está disponible para esa cuenta
  | "peticion" // 400: algo de la petición no le gustó
  | "proveedor_caido" // 5xx o no responde
  | "timeout"
  | "desconocido";

export type FalloProveedor = {
  tipo: TipoFallo;
  /** Lo que se le muestra al usuario final. */
  mensaje: string;
  /** Código HTTP que devuelve el gateway. */
  status: number;
  /** Si merece la pena intentar con el otro proveedor. */
  reintentable: boolean;
  /** Detalle técnico, solo para el log del servidor. */
  detalle: string;
};

const MENSAJES: Record<TipoFallo, string> = {
  sin_clave:
    "El asistente no está bien configurado ahora mismo. Avisa al administrador.",
  cuota:
    "El asistente está recibiendo muchas consultas. Inténtalo en un momento.",
  modelo:
    "El asistente no está bien configurado ahora mismo. Avisa al administrador.",
  peticion: "No se pudo procesar esa consulta. Prueba a reformularla.",
  proveedor_caido:
    "El servicio de IA no está disponible en este momento. Inténtalo en unos minutos.",
  timeout: "El asistente tardó demasiado en responder. Inténtalo de nuevo.",
  desconocido: "Ocurrió un error inesperado. Inténtalo de nuevo.",
};

/** Códigos HTTP que devolvemos según el tipo de fallo. */
const STATUS: Record<TipoFallo, number> = {
  sin_clave: 503,
  cuota: 429,
  modelo: 503,
  peticion: 400,
  proveedor_caido: 502,
  timeout: 504,
  desconocido: 500,
};

/** Solo tiene sentido cambiar de proveedor si el problema es del proveedor. */
const REINTENTABLE: TipoFallo[] = ["cuota", "proveedor_caido", "timeout"];

function detalleDe(e: unknown): string {
  if (e instanceof Error) return `${e.name}: ${e.message}`;
  return String(e);
}

/** Clasifica cualquier cosa que haya lanzado el SDK. */
export function clasificarFallo(e: unknown): FalloProveedor {
  let tipo: TipoFallo = "desconocido";

  if (LoadAPIKeyError.isInstance(e)) {
    tipo = "sin_clave";
  } else if (NoSuchModelError.isInstance(e)) {
    tipo = "modelo";
  } else if (RetryError.isInstance(e)) {
    // Se agotaron los reintentos del SDK: el último error manda.
    return clasificarFallo(e.lastError ?? e.errors?.[e.errors.length - 1] ?? e);
  } else if (APICallError.isInstance(e)) {
    const s = e.statusCode ?? 0;
    if (s === 401 || s === 403) tipo = "sin_clave";
    else if (s === 429 || s === 402) tipo = "cuota";
    else if (s === 404) tipo = "modelo";
    else if (s >= 500) tipo = "proveedor_caido";
    else if (s >= 400) tipo = "peticion";
    else tipo = e.isRetryable ? "proveedor_caido" : "desconocido";
  } else if (e instanceof Error) {
    // fetch abortado o red caída: el SDK no lo envuelve.
    if (e.name === "AbortError" || e.name === "TimeoutError") tipo = "timeout";
    else if (/fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(e.message)) {
      tipo = "proveedor_caido";
    }
  }

  return {
    tipo,
    mensaje: MENSAJES[tipo],
    status: STATUS[tipo],
    reintentable: REINTENTABLE.includes(tipo),
    detalle: detalleDe(e),
  };
}
