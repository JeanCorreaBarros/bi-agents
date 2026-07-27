/**
 * Límite de peticiones por app (ventana deslizante, en memoria).
 *
 * Evita que un bucle accidental —o un abuso— dispare la factura de IA.
 * Es en memoria porque el gateway se despliega como una instancia por
 * cliente; si algún día se escala horizontalmente habría que moverlo a
 * Redis, igual que el bus de sugerencias.
 */

type Bucket = number[]; // marcas de tiempo (ms) de las peticiones recientes

const globalForRL = globalThis as unknown as {
  __agentRateLimit?: Map<string, Bucket>;
};
const buckets: Map<string, Bucket> =
  globalForRL.__agentRateLimit ?? (globalForRL.__agentRateLimit = new Map());

const WINDOW_MS = 60_000;

export type RateLimitResult = {
  allowed: boolean;
  /** Peticiones restantes en la ventana actual. */
  remaining: number;
  /** Segundos que faltan para poder reintentar (solo si se bloqueó). */
  retryAfter: number;
};

/**
 * Consume una unidad del cupo de `key`.
 * @param limit peticiones permitidas por minuto. 0 o menos = sin límite.
 */
export function checkRateLimit(key: string, limit: number): RateLimitResult {
  if (!limit || limit <= 0) {
    return { allowed: true, remaining: Infinity, retryAfter: 0 };
  }

  const now = Date.now();
  const cutoff = now - WINDOW_MS;

  const recent = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (recent.length >= limit) {
    buckets.set(key, recent);
    const oldest = recent[0];
    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000)),
    };
  }

  recent.push(now);
  buckets.set(key, recent);

  // Limpieza ocasional para que el mapa no crezca sin fin.
  if (buckets.size > 500 && Math.random() < 0.02) {
    for (const [k, v] of buckets) {
      if (v.every((t) => t <= cutoff)) buckets.delete(k);
    }
  }

  return { allowed: true, remaining: limit - recent.length, retryAfter: 0 };
}

/** Respuesta 429 estándar. */
export function tooManyRequests(retryAfter: number): Response {
  return new Response(
    `Demasiadas peticiones. Reinténtalo en ${retryAfter} segundos.`,
    {
      status: 429,
      headers: { "Retry-After": String(retryAfter) },
    },
  );
}
