/**
 * Corre todas las pruebas del gateway.
 *
 *   npm test
 *
 * Todas funcionan sin red, sin claves de proveedor y sin levantar el servidor,
 * así que se pueden correr en cualquier momento sin gastar nada. Lo que toca
 * la base de datos deja las cosas como estaban.
 */

import { spawn } from "child_process";
import path from "path";

const SUITES = [
  { nombre: "MCP (F5)", archivo: "test-mcp.ts" },
  { nombre: "Endurecimiento (F6)", archivo: "test-f6.ts" },
  { nombre: "Configuración y filtros", archivo: "test-config.ts" },
  { nombre: "Historial (F8)", archivo: "test-history.ts" },
  { nombre: "Widget", archivo: "test-widget.ts" },
  { nombre: "Roles y permisos (scopes)", archivo: "test-scopes.ts" },
  { nombre: "MCPs integrados (F8)", archivo: "test-mcp-integrado.ts" },
  { nombre: "API pública", archivo: "test-api.ts" },
  { nombre: "App de escritorio", archivo: "test-escritorio.ts" },
];

function correr(archivo: string): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn(
      process.platform === "win32" ? "npx.cmd" : "npx",
      ["tsx", path.join("scripts", archivo)],
      { stdio: "inherit", shell: process.platform === "win32" },
    );
    p.on("close", (code) => resolve(code ?? 1));
  });
}

(async () => {
  const fallidas: string[] = [];

  for (const s of SUITES) {
    console.log(`\n${"=".repeat(52)}\n  ${s.nombre}\n${"=".repeat(52)}`);
    const code = await correr(s.archivo);
    if (code !== 0) fallidas.push(s.nombre);
  }

  console.log(`\n${"=".repeat(52)}`);
  if (fallidas.length === 0) {
    console.log(`  TODAS LAS PRUEBAS PASAN (${SUITES.length} suites)`);
  } else {
    console.log(`  FALLAN: ${fallidas.join(", ")}`);
  }
  console.log("=".repeat(52));
  process.exit(fallidas.length === 0 ? 0 : 1);
})();
