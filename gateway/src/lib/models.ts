/**
 * Catálogo de modelos con precios de referencia.
 *
 * Sirve para elegir en el panel sabiendo lo que cuesta cada uno. Los precios
 * están en dólares por millón de tokens (USD/1M) y son ORIENTATIVOS: los
 * proveedores los cambian, así que conviene contrastarlos con su web antes de
 * tomar decisiones de facturación.
 *
 * Última revisión: julio 2026.
 */

export type ModelInfo = {
  id: string;
  label: string;
  /** USD por millón de tokens de entrada. */
  inPrice: number;
  /** USD por millón de tokens de salida. */
  outPrice: number;
  /** Para qué encaja mejor. */
  hint: string;
  vision: boolean;
};

export const MODEL_CATALOG: Record<"openai" | "anthropic", ModelInfo[]> = {
  openai: [
    {
      id: "gpt-5-nano",
      label: "GPT-5 Nano",
      inPrice: 0.05,
      outPrice: 0.4,
      hint: "El más barato. Tareas simples y respuestas cortas.",
      vision: true,
    },
    {
      id: "gpt-5-mini",
      label: "GPT-5 Mini",
      inPrice: 0.25,
      outPrice: 2.0,
      hint: "Buen equilibrio precio/calidad para uso general.",
      vision: true,
    },
    {
      id: "gpt-5",
      label: "GPT-5",
      inPrice: 1.25,
      outPrice: 10.0,
      hint: "El más capaz de OpenAI. Tareas complejas.",
      vision: true,
    },
    {
      id: "gpt-4o",
      label: "GPT-4o",
      inPrice: 2.5,
      outPrice: 10.0,
      hint: "Generación anterior. Úsalo solo si ya dependías de él.",
      vision: true,
    },
  ],
  anthropic: [
    {
      id: "claude-haiku-4-5",
      label: "Claude Haiku 4.5",
      inPrice: 1.0,
      outPrice: 5.0,
      hint: "El más rápido y barato de Claude. Tareas simples.",
      vision: true,
    },
    {
      id: "claude-sonnet-5",
      label: "Claude Sonnet 5",
      inPrice: 3.0,
      outPrice: 15.0,
      hint: "Equilibrio recomendado. Precio de lanzamiento más bajo hasta el 31/08/2026.",
      vision: true,
    },
    {
      id: "claude-opus-5",
      label: "Claude Opus 5",
      inPrice: 5.0,
      outPrice: 25.0,
      hint: "Máxima calidad para trabajo complejo y agentes.",
      vision: true,
    },
  ],
};

/** Busca un modelo del catálogo; devuelve null si es uno personalizado. */
export function findModel(
  provider: string,
  id: string,
): ModelInfo | null {
  const lista = MODEL_CATALOG[provider as "openai" | "anthropic"];
  return lista?.find((m) => m.id === id) ?? null;
}

/**
 * Estima el costo de N tokens con el reparto típico de un chat
 * (aprox. 70 % entrada / 30 % salida).
 */
export function estimateCost(model: ModelInfo, totalTokens: number): number {
  const entrada = totalTokens * 0.7;
  const salida = totalTokens * 0.3;
  return (entrada * model.inPrice + salida * model.outPrice) / 1_000_000;
}
