/**
 * Permisos (scopes) del usuario, puestos por el servidor de la app host.
 *
 * Formato plano `recurso:accion` (ej. `orders:view`, `products.categories:edit`).
 * `*` = acceso total. La lista viaja en la cabecera `x-user-scopes` junto al
 * appToken — nunca la pone el navegador.
 *
 * Este es el control DURO del plan de roles: una herramienta cuyo scope el
 * usuario no trae, ni siquiera se le ofrece al modelo. Da igual lo que el
 * usuario diga en el chat: no hay forma de invocar lo que no existe.
 */

/** ¿El usuario con estos scopes puede usar algo que exige `required`? */
export function scopeAllowed(
  userScopes: string[] | undefined,
  required: string | null | undefined,
): boolean {
  const req = (required ?? "").trim();
  if (!req) return true; // la herramienta no exige nada: es para todos
  if (!userScopes || userScopes.length === 0) return false;
  if (userScopes.includes("*")) return true;
  return userScopes.includes(req);
}

/** Identidad que se reenvía a las herramientas al ejecutarlas. */
export type IdentidadUsuario = {
  userKey: string;
  scopes: string[];
};

/**
 * Cabeceras de identidad para el endpoint de una herramienta: así la app
 * puede RE-validar el permiso con su propia base de datos (defensa en
 * profundidad — si el gateway se equivocara, la app dice que no).
 */
export function identidadComoCabeceras(
  id: IdentidadUsuario | undefined,
): Record<string, string> {
  if (!id) return {};
  const h: Record<string, string> = {};
  if (id.userKey) h["x-user-key"] = id.userKey;
  if (id.scopes.length) h["x-user-scopes"] = id.scopes.join(",");
  return h;
}
