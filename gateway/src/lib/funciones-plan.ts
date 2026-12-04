/**
 * Qué incluye cada plan.
 *
 * Lo básico (chat, widget, historial y panel) va en todos. Lo demás se activa
 * por plan desde /master → Planes. El plan guarda las funciones como texto
 * separado por comas; "*" = todas (así quedan los planes creados antes de
 * existir esto, para que a nadie se le apague nada al actualizar).
 *
 * Se comprueba en el SERVIDOR (al configurar y, lo que gasta IA, también al
 * chatear). El panel solo lo refleja con candados: esconder un botón no es
 * seguridad.
 */

import { prisma } from "./db";

import { FUNCIONES, TODAS, leerFunciones, nombreFuncion, type Funcion } from "./funciones-catalogo";

export * from "./funciones-catalogo";

export type PlanDeEmpresa = {
  nombre: string;
  maxAgentes: number;
  funciones: Funcion[];
};

/**
 * Plan vigente de la empresa. Sin suscripción (bases antiguas) se trata como
 * completo: la empresa principal no paga y nunca debe quedarse sin nada.
 */
export async function planDeEmpresa(empresaId: string | null | undefined): Promise<PlanDeEmpresa> {
  const completo: PlanDeEmpresa = { nombre: "Completo", maxAgentes: 0, funciones: leerFunciones(TODAS) };
  if (!empresaId) return completo;
  const sus = await prisma.suscripcion.findUnique({
    where: { empresaId },
    select: { plan: { select: { nombre: true, maxAgentes: true, funciones: true } } },
  });
  if (!sus) return completo;
  return {
    nombre: sus.plan.nombre,
    maxAgentes: sus.plan.maxAgentes,
    funciones: leerFunciones(sus.plan.funciones),
  };
}

export async function planIncluye(empresaId: string | null | undefined, f: Funcion): Promise<boolean> {
  return (await planDeEmpresa(empresaId)).funciones.includes(f);
}

/** Mensaje estándar cuando algo no entra en el plan (para devolver con 402). */
export function fueraDelPlan(plan: PlanDeEmpresa, f: Funcion): string {
  return `${nombreFuncion(f)} no está incluido en tu plan ${plan.nombre}. Mejora el plan para activarlo.`;
}

/**
 * Atajo para las rutas: null si el plan lo incluye, o el mensaje para el 402.
 */
export async function bloqueoDePlan(empresaId: string | null | undefined, f: Funcion): Promise<string | null> {
  const plan = await planDeEmpresa(empresaId);
  return plan.funciones.includes(f) ? null : fueraDelPlan(plan, f);
}
