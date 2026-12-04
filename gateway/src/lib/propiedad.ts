/**
 * Quién puede ver y tocar qué agente.
 *
 * Hasta aquí bastaba con estar dentro del panel: `isAuthed` comprobaba que
 * hubiera sesión y ya. Eso hacía que cualquier usuario viera, editara y
 * borrara los agentes de todos los demás.
 *
 * La regla ahora es (SIEMPRE dentro de la empresa de la sesión):
 *   - propietario (`owner`)  → todos los agentes de SU empresa
 *   - `admin` y `viewer`     → solo los que ellos crearon
 *   - agente sin dueño       → solo el propietario
 *   - agente de otra empresa → no existe (404), sea cual sea el rol
 *
 * Un agente ajeno se responde con **404, no con 403**. Un 403 diría "existe,
 * pero no es tuyo", que ya es información: permitiría descubrir qué agentes
 * hay en el gateway probando ids. Con 404 el de otro y el que no existe se
 * ven igual.
 */

import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "./db";
import { sesionActual, type SesionAdmin } from "./admin-auth";

/** ¿Esta sesión ve todos los agentes de su empresa? */
export function veTodosLosAgentes(sesion: SesionAdmin): boolean {
  return sesion.role === "owner";
}

/**
 * Filtro para listar agentes según quién mira. TODA consulta de agentes del
 * panel debe pasar por aquí: es la frontera entre empresas.
 *
 * Siempre lleva la empresa. El propietario ve todos los de ella; los demás,
 * solo lo suyo (`ownerId` con su id nunca casa con `null`, así que los
 * agentes sin dueño quedan fuera sin tener que decirlo aparte).
 */
export function filtroDeAgentes(sesion: SesionAdmin): { empresaId: string; ownerId?: string } {
  return veTodosLosAgentes(sesion)
    ? { empresaId: sesion.empresaId }
    : { empresaId: sesion.empresaId, ownerId: sesion.id };
}

/**
 * Dueño que se le pone a un agente recién creado.
 *
 * En modo heredado la sesión no es un `AdminUser` real (su id es "legacy"),
 * así que no se puede apuntar a nadie: queda sin dueño, que es justamente
 * "solo lo ve el propietario".
 */
export function propietarioDeNuevoAgente(sesion: SesionAdmin): string | null {
  return sesion.legado ? null : sesion.id;
}

/** Los roles que pueden escribir. `viewer` mira y no toca. */
export function puedeEditar(sesion: SesionAdmin): boolean {
  return sesion.role === "owner" || sesion.role === "admin";
}

/**
 * Guardia de las rutas de un agente concreto.
 *
 * Devuelve la sesión si puede seguir, o la respuesta de error ya montada.
 * En las rutas se usa así:
 *
 *     const s = await agenteDeLaSesion(req, id);
 *     if (s instanceof NextResponse) return s;
 *
 * `escritura: true` en todo lo que modifique algo, para dejar fuera a
 * `viewer`.
 */
export async function agenteDeLaSesion(
  req: NextRequest,
  id: string,
  opciones: { escritura?: boolean } = {},
): Promise<SesionAdmin | NextResponse> {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });

  if (opciones.escritura && !puedeEditar(sesion)) {
    return new NextResponse("Tu rol no permite hacer cambios", { status: 403 });
  }

  const agente = await prisma.app.findFirst({
    where: { id, ...filtroDeAgentes(sesion) },
    select: { id: true },
  });
  if (!agente) return new NextResponse("Agente no encontrado", { status: 404 });

  return sesion;
}
