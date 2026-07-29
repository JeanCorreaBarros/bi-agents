/**
 * Salida de emergencia cuando nadie puede administrar el panel.
 *
 * Uso:
 *   npm run hacer-propietario            (lista los usuarios y sus roles)
 *   npm run hacer-propietario -- <usuario>
 *
 * Para qué sirve. Mientras no hay usuarios creados se entra con
 * ADMIN_PASSWORD y esa sesión es propietaria. En cuanto existe el primero esa
 * puerta se cierra, así que si ese primero se creó con rol «admin» o «viewer»
 * nadie puede crear usuarios ni cambiar roles: la API exige ser propietario
 * para ambas cosas, y el panel tampoco deja cambiarse el rol a uno mismo.
 *
 * Este script salta esa comprobación desde fuera, que es el único sitio desde
 * el que se puede.
 */

import "dotenv/config";
import { prisma } from "../src/lib/db";

async function main() {
  const usuario = process.argv[2]?.trim().toLowerCase();

  const todos = await prisma.adminUser.findMany({
    select: { username: true, name: true, role: true, active: true },
    orderBy: { createdAt: "asc" },
  });

  if (todos.length === 0) {
    console.log(
      "No hay ningún usuario creado.\n" +
        "Eso significa que la puerta heredada sigue abierta: entra con la\n" +
        "contraseña de ADMIN_PASSWORD y tendrás rol propietario.",
    );
    return;
  }

  if (!usuario) {
    console.log("Usuarios del panel:\n");
    for (const u of todos) {
      const marcas = [u.role, u.active ? "activo" : "DESACTIVADO"].join(" · ");
      console.log(`  ${u.username.padEnd(20)} ${u.name}  (${marcas})`);
    }
    const propietarios = todos.filter((u) => u.role === "owner" && u.active);
    console.log(
      propietarios.length > 0
        ? `\nHay ${propietarios.length} propietario(s) activo(s): no hace falta hacer nada.`
        : "\n⚠ No hay ningún propietario activo. Nadie puede gestionar el panel.",
    );
    console.log("\nPara ascender a alguien:");
    console.log("  npm run hacer-propietario -- <usuario>");
    return;
  }

  const existe = todos.find((u) => u.username === usuario);
  if (!existe) {
    console.error(`No hay ningún usuario «${usuario}».`);
    console.error(`Los que hay: ${todos.map((u) => u.username).join(", ")}`);
    process.exitCode = 1;
    return;
  }

  // Se reactiva de paso: un propietario desactivado no puede entrar, así que
  // ascenderlo sin más dejaría el panel igual de bloqueado.
  await prisma.adminUser.update({
    where: { username: usuario },
    data: { role: "owner", active: true },
  });

  console.log(
    `«${usuario}» (${existe.name}) ahora es propietario y está activo.`,
  );
  if (existe.role !== "owner") {
    console.log(`Antes era «${existe.role}».`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
