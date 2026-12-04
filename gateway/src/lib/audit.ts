/**
 * Auditoría de herramientas (F5 del plan de roles).
 *
 * Cada ejecución de una herramienta (REST o MCP) deja rastro: qué app, qué
 * usuario (x-user-key), qué herramienta, con qué argumentos y si salió bien.
 * El contenido de la conversación NO se guarda aquí — esto audita acciones,
 * no lecturas.
 */

import { prisma } from "./db";
import { ajustesDelGateway } from "./ajustes";

/** Los argumentos se recortan: es auditoría, no un volcado de datos. */
const MAX_ARGS = 1000;

/* ---------- limpieza por retención ---------- */

/**
 * Última vez que se limpió, en este proceso. No se guarda en la base a
 * propósito: si el servidor se reinicia y se limpia una vez de más, no pasa
 * nada — borrar lo ya caducado dos veces da el mismo resultado.
 */
let ultimaLimpieza = 0;
const UN_DIA = 24 * 60 * 60 * 1000;

/**
 * Borra los registros de auditoría más viejos que la retención configurada
 * (Configuración → Parámetros del gateway).
 *
 * Hasta ahora ese número se guardaba y no lo miraba nadie: la tabla crecía
 * para siempre. Devuelve cuántos borró.
 */
export async function limpiarAuditoria(): Promise<number> {
  // Cada empresa tiene su propia retención: se limpia empresa por empresa,
  // solo sobre los registros de SUS agentes.
  const empresas = await prisma.empresa.findMany({ select: { id: true } });
  let total = 0;
  for (const e of empresas) {
    const { auditRetentionDays } = await ajustesDelGateway(e.id);
    if (!auditRetentionDays || auditRetentionDays <= 0) continue;
    const apps = await prisma.app.findMany({ where: { empresaId: e.id }, select: { id: true } });
    if (apps.length === 0) continue;
    const corte = new Date(Date.now() - auditRetentionDays * UN_DIA);
    const { count } = await prisma.toolCallLog.deleteMany({
      where: { appId: { in: apps.map((a) => a.id) }, createdAt: { lt: corte } },
    });
    total += count;
  }
  return total;
}

/**
 * Lo mismo, pero como mucho una vez al día y sin hacer esperar a nadie.
 *
 * No hay cron dentro de la aplicación, así que la limpieza se engancha a algo
 * que ya ocurre: cada vez que alguien abre la auditoría en el panel. Con la
 * guarda de 24 h, abrir la pantalla veinte veces sigue costando una sola
 * pasada. Para un cron de verdad está `npm run auditoria:limpiar`.
 */
export function limpiarAuditoriaSiTocaEnSegundoPlano(): void {
  const ahora = Date.now();
  if (ahora - ultimaLimpieza < UN_DIA) return;
  ultimaLimpieza = ahora;
  limpiarAuditoria().catch(() => {
    // Si falla se reintenta mañana: la limpieza nunca debe romper la pantalla
    // que la disparó.
  });
}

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
  // El interruptor es de la empresa dueña del agente.
  prisma.app
    .findUnique({ where: { id: entrada.appId }, select: { empresaId: true } })
    .then((a) =>
      a?.empresaId
        ? prisma.adminSettings.findUnique({
            where: { id: a.empresaId },
            select: { guardarTrazaMcp: true },
          })
        : null,
    )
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
