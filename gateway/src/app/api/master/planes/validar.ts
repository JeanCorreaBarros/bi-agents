import { guardarFunciones } from "@/lib/funciones-plan";

/** Valida los campos editables de un plan. `nuevo` exige nombre. */
export function datosDePlan(
  b: Record<string, unknown> | null,
  nuevo = false,
): { data: Record<string, unknown> } | { error: string } {
  if (!b) return { error: "Body inválido" };
  const data: Record<string, unknown> = {};
  if (b.nombre !== undefined || nuevo) {
    const n = String(b.nombre ?? "").trim();
    if (!n) return { error: "Falta el nombre del plan" };
    data.nombre = n;
  }
  const num = (k: string, min: number, max: number, entero = false) => {
    if (b[k] === undefined) return null;
    const v = Number(b[k]);
    if (!Number.isFinite(v) || v < min || v > max || (entero && !Number.isInteger(v))) {
      return `Valor inválido en ${k}`;
    }
    data[k] = v;
    return null;
  };
  const err =
    num("precioMensual", 0, 1_000_000) ??
    num("maxAgentes", 0, 100_000, true) ??
    num("maxMensajesMes", 0, 1_000_000_000, true) ??
    num("recargoConsumo", 0, 100);
  if (err) return { error: err };
  if (b.moneda !== undefined) {
    const m = String(b.moneda).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(m)) return { error: "Moneda inválida (ej. USD, COP)" };
    data.moneda = m;
  }
  if (typeof b.activo === "boolean") data.activo = b.activo;
  if (b.funciones !== undefined) {
    if (!Array.isArray(b.funciones)) return { error: "Las funciones deben ser una lista" };
    data.funciones = guardarFunciones(b.funciones);
  }
  return { data };
}
