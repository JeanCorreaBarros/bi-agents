/**
 * Catálogo de funciones por plan. Sin dependencias de servidor: lo usa
 * también el panel (navegador). La lógica con base de datos está en
 * funciones-plan.ts.
 */

export const FUNCIONES = [
  { id: "herramientas", nombre: "Herramientas y Swagger" },
  { id: "mcp", nombre: "Servidores MCP" },
  { id: "proactividad", nombre: "Proactividad" },
  { id: "consultas", nombre: "Consultas entre agentes" },
  { id: "usuarios", nombre: "Usuarios y roles" },
  { id: "escritorio", nombre: "App de escritorio" },
  { id: "api", nombre: "API para tus aplicaciones" },
  { id: "auditoria", nombre: "Auditoría y moderación" },
] as const;

export type Funcion = (typeof FUNCIONES)[number]["id"];

export const TODAS = "*";

export function esFuncion(v: unknown): v is Funcion {
  return typeof v === "string" && FUNCIONES.some((f) => f.id === v);
}

/** Texto guardado → lista de funciones. */
export function leerFunciones(v: string | null | undefined): Funcion[] {
  const t = (v ?? "").trim();
  if (t === TODAS) return FUNCIONES.map((f) => f.id);
  return t.split(",").map((x) => x.trim()).filter(esFuncion);
}

/** Lista → texto guardado (todas = "*", para que los planes completos sigan completos). */
export function guardarFunciones(lista: unknown[]): string {
  const ok = [...new Set(lista.filter(esFuncion))];
  return ok.length === FUNCIONES.length ? TODAS : ok.join(",");
}

export const nombreFuncion = (f: Funcion) => FUNCIONES.find((x) => x.id === f)?.nombre ?? f;
