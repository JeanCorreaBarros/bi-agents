/**
 * Crea (o restablece) el usuario de demostración del panel.
 *
 *   npm run db:demo
 *
 * Solo para desarrollo local: rol «admin» (configura agentes, no gestiona
 * usuarios). Si ya existe, le vuelve a poner esta contraseña y lo activa.
 * No lo ejecutes contra una base de datos de producción.
 */

import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

export const DEMO_USUARIO = "demo";
export const DEMO_CLAVE = "BiAgents-Demo-2026";

/** Mismo formato que hashPassword() de src/lib/admin-auth.ts. */
function hash(plain: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(plain, salt, 32);
  return `scrypt$${salt.toString("base64")}$${derived.toString("base64")}`;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const u = await prisma.adminUser.upsert({
      where: { username: DEMO_USUARIO },
      update: { passwordHash: hash(DEMO_CLAVE), active: true },
      create: {
        username: DEMO_USUARIO,
        name: "Usuario demo",
        passwordHash: hash(DEMO_CLAVE),
        role: "admin",
        active: true,
      },
      select: { username: true, role: true },
    });
    console.log(`Usuario demo listo: ${u.username} (rol ${u.role}). La contraseña está en este script.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
