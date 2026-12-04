/**
 * Crea (o restablece) la empresa de demostración con su propietario y cinco
 * agentes que se consultan entre sí.
 *
 *   npm run db:empresa-demo
 *
 * La contraseña sale de EMPRESA_DEMO_CLAVE (.env). Si no está, se genera una y
 * se guarda ahí para no perderla. En producción usa el botón de /master →
 * Empresas → "Empresa demo", que hace lo mismo.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { claveAleatoria, prepararEmpresaDemo } from "../src/lib/empresa-demo";

async function main() {
  let clave = process.env.EMPRESA_DEMO_CLAVE;
  if (!clave) {
    clave = claveAleatoria();
    const env = path.join(process.cwd(), ".env");
    fs.appendFileSync(env, `\n# Empresa de demostración (npm run db:empresa-demo)\nEMPRESA_DEMO_CLAVE=${clave}\n`);
    console.log("Contraseña nueva guardada en .env (EMPRESA_DEMO_CLAVE).");
  }
  const r = await prepararEmpresaDemo(clave);
  console.log(
    `${r.creada ? "Creada" : "Restablecida"} la empresa "${r.empresa}". Usuario: ${r.usuario}. ` +
      `Agentes nuevos: ${r.agentesNuevos}. La contraseña está en .env (EMPRESA_DEMO_CLAVE).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
