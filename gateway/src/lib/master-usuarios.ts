import { prisma } from "./db";

/**
 * Reglas compartidas para que el superadministrador gestione los usuarios de
 * una empresa desde /master.
 *
 * Las contraseñas se guardan con hash (scrypt): nadie puede verlas, ni el
 * master. Lo que sí puede es ponerles una nueva, que se muestra una sola vez.
 */

export const ROLES_VALIDOS = ["owner", "admin", "viewer"] as const;
export const USUARIO_RE = /^[a-z0-9._-]{3,32}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ¿Quedaría la empresa sin ningún propietario activo si este usuario deja de serlo? */
export async function seQuedaSinPropietario(empresaId: string, sinContar: string): Promise<boolean> {
  const otros = await prisma.adminUser.count({
    where: { empresaId, role: "owner", active: true, id: { not: sinContar } },
  });
  return otros === 0;
}

export function validarClave(clave: string): string | null {
  if (clave.length < 8 || clave.length > 200) return "La contraseña debe tener al menos 8 caracteres";
  return null;
}
