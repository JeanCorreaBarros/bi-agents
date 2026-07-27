/**
 * Abstracción de proveedor.
 *
 * Devuelve un modelo del Vercel AI SDK según el proveedor, inyectando la key
 * POR APP (descifrada). Cambiar de OpenAI a Claude es solo cambiar el campo
 * `provider` de la app en la BD — nada más en el código.
 */

import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";

export function getModel(provider: string, model: string, apiKey: string) {
  switch (provider) {
    case "openai":
      return createOpenAI({ apiKey })(model);
    case "anthropic":
      return createAnthropic({ apiKey })(model);
    default:
      throw new Error(`Proveedor no soportado: ${provider}`);
  }
}
