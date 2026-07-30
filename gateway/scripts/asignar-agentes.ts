/**
 * Pone dueño a los agentes que no lo tienen.
 *
 * Uso:
 *   npm run agentes:asignar               (enseña qué haría, sin tocar nada)
 *   npm run agentes:asignar -- --aplicar  (lo hace)
 *   npm run agentes:asignar -- --aplicar --usuario <usuario>
 *
 * Para qué sirve. Hasta ahora los agentes no tenían dueño: cualquiera que
 * entrara al panel los veía todos. Al añadir el campo `ownerId`, los que ya
 * existían se quedaron sin asignar. Sin dueño solo los ve el propietario del
 * gateway, así que no desaparecen — pero conviene ponerles nombre.
 *
 * Por defecto van al primer propietario activo. Se puede correr las veces que
 * haga falta: solo toca los que siguen sin dueño.
 */

import "dotenv/config";
import { prisma } from "../src/lib/db";

async function main() {
  const args = process.argv.slice(2);
  const aplicar = args.includes("--aplicar");
  const iUsuario = args.indexOf("--usuario");
  const pedido = iUsuario >= 0 ? args[iUsuario + 1]?.trim().toLowerCase() : "";

  const huerfanos = await prisma.app.findMany({
    where: { ownerId: null },
    select: { id: true, slug: true, name: true },
    orderBy: { createdAt: "asc" },
  });

  if (huerfanos.length === 0) {
    console.log("Todos los agentes tienen dueño. No hay nada que hacer.");
    return;
  }

  // A quién se le asignan.
  const destino = pedido
    ? await prisma.adminUser.findUnique({ where: { username: pedido } })
    : await prisma.adminUser.findFirst({
        where: { role: "owner", active: true },
        orderBy: { createdAt: "asc" },
      });

  if (!destino) {
    console.error(
      pedido
        ? `No hay ningún usuario «${pedido}».`
        : "No hay ningún propietario activo al que asignárselos.\n" +
            "Crea uno, o asciende a alguien:  npm run hacer-propietario -- <usuario>",
    );
    process.exitCode = 1;
    return;
  }
  if (!destino.active) {
    console.error(
      `«${destino.username}» está desactivado. Un dueño que no puede entrar\n` +
        "deja sus agentes igual de inaccesibles que sin dueño.",
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `${huerfanos.length} agente(s) sin dueño → ${destino.username} (${destino.name}):\n`,
  );
  for (const a of huerfanos) {
    console.log(`  ${a.slug.padEnd(24)} ${a.name}`);
  }

  if (!aplicar) {
    console.log("\nEsto ha sido un ensayo. Para hacerlo de verdad:");
    console.log("  npm run agentes:asignar -- --aplicar");
    return;
  }

  const { count } = await prisma.app.updateMany({
    where: { ownerId: null },
    data: { ownerId: destino.id },
  });
  console.log(`\n${count} agente(s) asignado(s) a «${destino.username}».`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
