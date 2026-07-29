/**
 * Auditoría de herramientas (F5 del plan de roles).
 *
 * Cada ejecución de una herramienta (REST o MCP) deja rastro: qué app, qué
 * usuario (x-user-key), qué herramienta, con qué argumentos y si salió bien.
 * El contenido de la conversación NO se guarda aquí — esto audita acciones,
 * no lecturas.
 */

import { prisma } from "./db";

/** Los argumentos se recortan: es auditoría, no un volcado de datos. */
const MAX_ARGS = 1000;

export function registrarToolCall(entrada: {
  appId: string;
  userKey?: string | null;
  tool: string;
  args: unknown;
  ok: boolean;
  ms: number;
}): void {
  let args: string | null = null;
  try {
    args = JSON.stringify(entrada.args).slice(0, MAX_ARGS);
  } catch {
    /* argumentos no serializables: se audita sin ellos */
  }

  // Fuego y olvido: la auditoría nunca debe romper ni retrasar la respuesta.
  // El interruptor está en Configuración → Notificaciones; si está apagado no
  // se escribe nada.
  prisma.adminSettings
    .findUnique({
      where: { id: "singleton" },
      select: { guardarTrazaMcp: true },
    })
    .then((s) => {
      if (s && s.guardarTrazaMcp === false) return;
      return prisma.toolCallLog.create({
        data: {
          appId: entrada.appId,
          userKey: entrada.userKey || null,
          tool: entrada.tool,
          args,
          ok: entrada.ok,
          ms: entrada.ms,
        },
      });
    })
    .catch(() => {});
}
