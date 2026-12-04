/**
 * Parámetros globales del gateway (Configuración → Parámetros del gateway).
 *
 * Vive aquí y no dentro de su ruta porque lo leen dos sitios: la propia
 * pantalla de configuración y el alta de un agente nuevo. Cuando cada uno
 * tenía su copia de los valores por defecto, la pantalla enseñaba unos y el
 * agente nacía con otros — que es exactamente lo que pasaba: el formulario
 * proponía Claude porque estaba escrito a mano en `MODEL_HINTS`, sin mirar
 * nunca lo que el administrador había guardado.
 */

import { prisma } from "./db";
import { EMPRESA_PRINCIPAL } from "./empresas";

/** Con lo que trabaja el gateway si nunca se ha tocado nada. */
export const AJUSTES_POR_DEFECTO = {
  defaultProvider: "anthropic",
  defaultModel: "claude-sonnet-4-5-20250929",
  defaultRateLimit: 30,
  sessionHours: 8,
  auditRetentionDays: 90,
  /**
   * Gasto mensual de UN agente a partir del cual se avisa, en dólares.
   * 0 = sin aviso.
   */
  avisoCostoMensual: 0,
};

export type AjustesGateway = typeof AJUSTES_POR_DEFECTO;

/**
 * Los parámetros guardados, ya con los valores por defecto aplicados.
 *
 * Si la base no responde se devuelven los de fábrica en vez de propagar el
 * error: esto se consulta al crear un agente, y no poder leer un parámetro
 * opcional no es motivo para no dejar crearlo.
 */
export async function ajustesDelGateway(
  empresaId: string = EMPRESA_PRINCIPAL,
): Promise<AjustesGateway> {
  const s = await prisma.adminSettings
    .findUnique({
      where: { id: empresaId },
      select: {
        defaultProvider: true,
        defaultModel: true,
        defaultRateLimit: true,
        sessionHours: true,
        auditRetentionDays: true,
        avisoCostoMensual: true,
      },
    })
    .catch(() => null);

  return {
    defaultProvider: s?.defaultProvider ?? AJUSTES_POR_DEFECTO.defaultProvider,
    defaultModel: s?.defaultModel ?? AJUSTES_POR_DEFECTO.defaultModel,
    defaultRateLimit:
      s?.defaultRateLimit ?? AJUSTES_POR_DEFECTO.defaultRateLimit,
    sessionHours: s?.sessionHours ?? AJUSTES_POR_DEFECTO.sessionHours,
    auditRetentionDays:
      s?.auditRetentionDays ?? AJUSTES_POR_DEFECTO.auditRetentionDays,
    avisoCostoMensual:
      s?.avisoCostoMensual ?? AJUSTES_POR_DEFECTO.avisoCostoMensual,
  };
}
