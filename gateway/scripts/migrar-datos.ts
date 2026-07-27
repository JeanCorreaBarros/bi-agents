/**
 * Copia los datos entre bases de datos (SQLite → PostgreSQL).
 *
 *   npm run datos:exportar    ← ANTES de cambiar el proveedor en schema.prisma
 *   npm run datos:importar    ← DESPUÉS, ya apuntando a Postgres
 *
 * Por qué en dos pasos: Prisma solo habla con el proveedor que diga
 * `schema.prisma`. En cuanto lo cambies a postgresql, el cliente ya no sabrá
 * leer el archivo dev.db. Así que primero se saca todo a un JSON y después se
 * mete en la base nueva.
 *
 * ⚠️ La ENCRYPTION_KEY tiene que ser LA MISMA en el destino. Las claves de
 * proveedor viajan cifradas; con otra clave maestra quedarían ilegibles y
 * habría que volver a pegarlas a mano.
 */

import fs from "fs";
import path from "path";
import { prisma } from "../src/lib/db";

const ARCHIVO = path.join(process.cwd(), "backup-datos.json");

/**
 * El orden importa al importar: primero las tablas de las que dependen las
 * demás. App va antes que todo lo que lleva appId.
 */
const TABLAS = [
  "app",
  "adminSettings",
  "appApiKey",
  "appTool",
  "appMcpServer",
  "proactiveRule",
  "appEvent",
  "suggestion",
  "usageLog",
  "conversation",
  "message",
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tabla = (n: string) => (prisma as any)[n];

async function exportar() {
  const datos: Record<string, unknown[]> = {};
  for (const t of TABLAS) {
    datos[t] = await tabla(t).findMany();
    console.log(`  ${t.padEnd(16)} ${datos[t].length} filas`);
  }
  fs.writeFileSync(ARCHIVO, JSON.stringify(datos, null, 2));
  console.log(`\nGuardado en ${ARCHIVO}`);
  console.log(
    "\nSIGUIENTE PASO: cambia provider a \"postgresql\" en prisma/schema.prisma,\n" +
      "pon el DATABASE_URL de Postgres, ejecuta `npm run db:push` y luego\n" +
      "`npm run datos:importar`.",
  );
}

async function importar() {
  if (!fs.existsSync(ARCHIVO)) {
    console.error(`No existe ${ARCHIVO}. Ejecuta antes: npm run datos:exportar`);
    process.exit(1);
  }
  const datos = JSON.parse(fs.readFileSync(ARCHIVO, "utf8")) as Record<
    string,
    Record<string, unknown>[]
  >;

  // Si ya hay datos, se para: mejor eso que duplicar o pisar algo.
  const apps = await prisma.app.count();
  if (apps > 0) {
    console.error(
      `La base de destino ya tiene ${apps} apps. Vacíala antes o importa a una limpia.`,
    );
    process.exit(1);
  }

  for (const t of TABLAS) {
    const filas = datos[t] ?? [];
    if (!filas.length) {
      console.log(`  ${t.padEnd(16)} (vacía)`);
      continue;
    }
    // Las fechas vuelven del JSON como texto; Prisma espera Date.
    const limpias = filas.map((f) => {
      const o: Record<string, unknown> = { ...f };
      for (const [k, v] of Object.entries(o)) {
        if (
          typeof v === "string" &&
          /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v)
        ) {
          o[k] = new Date(v);
        }
      }
      return o;
    });

    // Una a una: si algo falla, se ve exactamente cuál y por qué.
    let ok = 0;
    for (const fila of limpias) {
      try {
        await tabla(t).create({ data: fila });
        ok++;
      } catch (e) {
        console.error(
          `  ⚠ ${t}: una fila no se pudo copiar — ${
            e instanceof Error ? e.message.split("\n")[0] : String(e)
          }`,
        );
      }
    }
    console.log(`  ${t.padEnd(16)} ${ok}/${filas.length} filas`);
  }
  console.log("\nImportación terminada.");
  console.log(
    "Comprueba que puedes entrar a /admin y que tus agentes siguen con su clave.",
  );
}

(async () => {
  const modo = process.argv[2];
  if (modo !== "exportar" && modo !== "importar") {
    console.error("Uso: tsx scripts/migrar-datos.ts exportar|importar");
    process.exit(1);
  }
  console.log(modo === "exportar" ? "EXPORTANDO:" : "IMPORTANDO:");
  await (modo === "exportar" ? exportar() : importar());
  await prisma.$disconnect();
})();
