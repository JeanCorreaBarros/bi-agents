/**
 * Guarda en la base los endpoints que se decidió importar de un Swagger.
 *
 * La usan dos sitios que deciden la selección de forma distinta:
 *   - el panel (POST /api/admin/apps/[id]/api-import), donde elige un humano
 *     marcando casillas;
 *   - la sincronización por token (POST /api/apps/sync-openapi), donde la
 *     app llamante no elige nada: se aplica la misma regla por defecto que
 *     el asistente del panel sugiere de entrada (ver ese endpoint).
 *
 * Vive aparte para que las dos entradas se comporten EXACTAMENTE igual al
 * guardar — un solo sitio que decide qué es "crear" y qué es "actualizar sin
 * apagar lo que ya estaba activo", en vez de dos copias que un día se
 * desincronizan sin que nadie lo note.
 */

import { prisma } from "./db";
import { Prisma } from "@prisma/client";

export const METODOS_HTTP = ["GET", "POST", "PUT", "PATCH", "DELETE"];

export type CandidatoParaGuardar = {
  method: string;
  path: string;
  name: string;
  description: string;
  schema: Record<string, unknown>;
  enabled: boolean;
};

export type ResultadoGuardado = {
  creados: number;
  actualizados: number;
  omitidosPorNombre: string[];
};

/**
 * Crea o actualiza las herramientas de un grupo ya existente.
 *
 * Reimportar preserva el `enabled` de lo que ya había: si un endpoint ya
 * estaba activado, volver a importar el mismo Swagger no lo apaga. Solo los
 * endpoints NUEVOS nacen con el `enabled` que traigan en `seleccionados`.
 *
 * Un nombre que ya usa OTRA herramienta (manual, o de otro grupo) no se pisa:
 * se omite y se informa, para que se resuelva a mano en vez de sobrescribir
 * algo que no vino de aquí.
 */
export async function guardarEndpointsImportados(
  appId: string,
  grupoId: string,
  baseUrl: string,
  seleccionados: CandidatoParaGuardar[],
): Promise<ResultadoGuardado> {
  let creados = 0;
  let actualizados = 0;
  const omitidosPorNombre: string[] = [];

  for (const c of seleccionados) {
    const endpoint = `${baseUrl}${c.path}`;
    try {
      const existente = await prisma.appTool.findUnique({
        where: { appId_name: { appId, name: c.name } },
      });

      if (existente && existente.apiImportadaId === grupoId) {
        await prisma.appTool.update({
          where: { id: existente.id },
          data: {
            description: c.description,
            endpoint,
            schema: JSON.stringify(c.schema),
            method: c.method,
          },
        });
        actualizados++;
      } else if (existente) {
        omitidosPorNombre.push(c.name);
      } else {
        await prisma.appTool.create({
          data: {
            appId,
            name: c.name,
            description: c.description,
            endpoint,
            schema: JSON.stringify(c.schema),
            method: c.method,
            enabled: c.enabled,
            apiImportadaId: grupoId,
          },
        });
        creados++;
      }
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        omitidosPorNombre.push(c.name);
        continue;
      }
      throw e;
    }
  }

  return { creados, actualizados, omitidosPorNombre };
}
