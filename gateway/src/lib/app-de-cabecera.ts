import { prisma } from "./db";
import { EMPRESA_PRINCIPAL } from "./empresas";
import { urlPublica, type AppArchivos } from "./archivos";

/**
 * Resuelve qué agente está llamando a un MCP integrado, y con qué dirección
 * pública hay que armar sus links de descarga.
 *
 * El gateway manda `x-app-id` al conectar con cualquier servidor MCP. Los
 * integrados lo usan para trabajar sobre los datos de ESE agente (su carpeta
 * de archivos, por ejemplo) en vez de sobre un ajuste global del servidor.
 */
export async function appDeCabecera(
  headers: Headers,
): Promise<{ app: AppArchivos; base: string }> {
  const id = (headers.get("x-app-id") ?? "").trim();
  if (!id) {
    throw new Error(
      "Falta la cabecera x-app-id: este servidor MCP debe llamarse desde el gateway, no directamente.",
    );
  }
  const [app, ajustes] = await Promise.all([
    prisma.app.findUnique({
      where: { id },
      select: { slug: true, filesDir: true },
    }),
    prisma.adminSettings
      .findUnique({ where: { id: EMPRESA_PRINCIPAL }, select: { publicUrl: true } })
      .catch(() => null),
  ]);
  if (!app) throw new Error("El agente indicado en x-app-id no existe.");
  return { app, base: urlPublica(ajustes?.publicUrl, headers) };
}
