/**
 * Bus de mensajes en memoria (F4).
 *
 * Permite empujar sugerencias proactivas a los chats que están abiertos
 * (conectados por SSE). Es en memoria a propósito: el gateway se despliega
 * como UNA instancia por cliente/app, así que no hace falta Redis ni un
 * servidor de sockets aparte.
 *
 * ⚠️ Si algún día se escala a varias instancias del mismo gateway, esto hay
 * que cambiarlo por un pub/sub compartido (Redis, etc.), porque cada
 * instancia solo conoce sus propias conexiones.
 */

export type Suggestion = {
  id: string;
  type: "suggestion";
  eventType: string;
  message: string;
  createdAt: string;
};

type Subscriber = {
  appId: string;
  /** Sesión/usuario concreto. null = recibe todo lo de la app. */
  sessionKey: string | null;
  send: (s: Suggestion) => void;
};

// Singleton: en dev, el hot reload recarga el módulo y perdería las conexiones.
const globalForBus = globalThis as unknown as { __agentBus?: Set<Subscriber> };
const subscribers: Set<Subscriber> =
  globalForBus.__agentBus ?? (globalForBus.__agentBus = new Set());

/** Registra un suscriptor. Devuelve la función para darse de baja. */
export function subscribe(sub: Subscriber): () => void {
  subscribers.add(sub);
  return () => {
    subscribers.delete(sub);
  };
}

/**
 * Publica una sugerencia.
 * - Si el evento trae `sessionKey`, solo llega a esa sesión (y a los
 *   suscriptores que no declararon sesión).
 * - Si no lo trae, llega a todos los chats abiertos de esa app.
 */
export function publish(
  appId: string,
  sessionKey: string | null,
  suggestion: Suggestion,
): number {
  let delivered = 0;
  for (const sub of subscribers) {
    if (sub.appId !== appId) continue;
    if (sessionKey && sub.sessionKey && sub.sessionKey !== sessionKey) continue;
    try {
      sub.send(suggestion);
      delivered++;
    } catch {
      /* una conexión rota no debe romper la entrega a las demás */
    }
  }
  return delivered;
}

/** Nº de chats abiertos de una app (útil para depurar). */
export function connectionCount(appId: string): number {
  let n = 0;
  for (const sub of subscribers) if (sub.appId === appId) n++;
  return n;
}
