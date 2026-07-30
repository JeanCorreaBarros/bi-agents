/**
 * Borra los registros de auditoría caducados.
 *
 *   npm run auditoria:limpiar
 *
 * La aplicación ya lo hace sola, como mucho una vez al día, cuando alguien
 * abre la auditoría en el panel. Este script existe para ponerlo en un cron
 * y no depender de que alguien entre a mirar.
 *
 * Cuántos días se conservan se configura en Configuración → Parámetros del
 * gateway. Con 0 o sin configurar, no borra nada.
 */

import "dotenv/config";
import { prisma } from "../src/lib/db";
import { limpiarAuditoria } from "../src/lib/audit";
import { ajustesDelGateway } from "../src/lib/ajustes";

async function main() {
  const { auditRetentionDays } = await ajustesDelGateway();
  const antes = await prisma.toolCallLog.count();

  const borrados = await limpiarAuditoria();

  console.log(`Retención configurada: ${auditRetentionDays} día(s).`);
  console.log(`Registros antes: ${antes}. Borrados: ${borrados}. Quedan: ${antes - borrados}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
