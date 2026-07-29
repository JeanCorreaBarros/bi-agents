/**
 * Construye las herramientas (tool calling) de una app para el Vercel AI SDK.
 *
 * Cada AppTool define un JSON Schema de parámetros y un `endpoint`. Cuando el
 * modelo llama la herramienta, el gateway hace POST a ese endpoint (la API de
 * la app) con los argumentos y devuelve el resultado al modelo.
 *
 * Si la app tiene `toolSecret`, se envía en la cabecera `x-tool-secret` para
 * que la app pueda comprobar que la llamada viene del gateway y no de
 * cualquiera que conozca la URL.
 */

import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import type { AppTool } from "@prisma/client";
import {
  scopeAllowed,
  identidadComoCabeceras,
  type IdentidadUsuario,
} from "./scopes";
import { registrarToolCall } from "./audit";

/** Tiempo máximo de espera por herramienta (evita colgar la respuesta). */
const TOOL_TIMEOUT_MS = 10_000;

export function buildTools(
  appTools: AppTool[],
  toolSecret?: string | null,
  usuario?: IdentidadUsuario,
): ToolSet {
  const tools: ToolSet = {};

  // Fuera del menú: las desconectadas desde el lienzo Y las que exigen un
  // permiso que este usuario no trae. Esto es el control duro por rol — una
  // herramienta filtrada aquí no existe para el modelo, pida lo que pida.
  for (const t of appTools.filter(
    (t) => t.enabled && scopeAllowed(usuario?.scopes, t.requiredScope),
  )) {
    let parsedSchema: unknown;
    try {
      parsedSchema = JSON.parse(t.schema);
    } catch {
      // Schema inválido → se ignora esta tool (no rompe el chat).
      continue;
    }

    tools[t.name] = dynamicTool({
      description: t.description,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      inputSchema: jsonSchema(parsedSchema as any),
      execute: async (input) => {
        const inicio = Date.now();
        const auditar = (ok: boolean) =>
          registrarToolCall({
            appId: t.appId,
            userKey: usuario?.userKey,
            tool: t.name,
            args: input,
            ok,
            ms: Date.now() - inicio,
          });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TOOL_TIMEOUT_MS);
        try {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            // Quién originó la llamada: la app puede RE-validar el permiso
            // contra su propia base de datos (defensa en profundidad).
            ...identidadComoCabeceras(usuario),
          };
          if (toolSecret) headers["x-tool-secret"] = toolSecret;

          const res = await fetch(t.endpoint, {
            method: "POST",
            headers,
            body: JSON.stringify({ args: input }),
            signal: controller.signal,
          });
          const text = await res.text();
          if (!res.ok) {
            auditar(false);
            return { error: `Tool '${t.name}' devolvió ${res.status}: ${text}` };
          }
          auditar(true);
          try {
            return JSON.parse(text);
          } catch {
            return { result: text };
          }
        } catch (e) {
          auditar(false);
          const aborted = e instanceof Error && e.name === "AbortError";
          return {
            error: aborted
              ? `La herramienta '${t.name}' tardó demasiado en responder.`
              : `Fallo llamando la tool '${t.name}': ${String(e)}`,
          };
        } finally {
          clearTimeout(timer);
        }
      },
    });
  }

  return tools;
}
