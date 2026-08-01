/**
 * Construye las herramientas (tool calling) de una app para el Vercel AI SDK.
 *
 * Hay dos familias, que se llaman de forma distinta:
 *
 *   - Herramientas manuales (`apiImportadaId` vacío) — las que se dan de alta
 *     a mano desde el panel, desde siempre. El gateway hace SIEMPRE `POST` a
 *     `endpoint` con el cuerpo `{ args: {...} }`. Este comportamiento NO
 *     cambia: cambiar el contrato de golpe rompería cualquier backend propio
 *     que ya lo espera así.
 *
 *   - Herramientas importadas de un Swagger (`apiImportadaId` presente) —
 *     hablan REST de verdad: usan el método del propio endpoint (GET, POST,
 *     PUT, PATCH, DELETE), sustituyen `{parámetros}` en la ruta y mandan el
 *     resto por query (GET/DELETE) o como cuerpo JSON tal cual (el resto).
 *     Se autentican con la cabecera guardada al importar, no con el
 *     `toolSecret` de la app (que es para el backend PROPIO, no para una API
 *     de terceros).
 *
 * Si la app tiene `toolSecret`, se envía en `x-tool-secret` — solo a las
 * herramientas manuales — para que el backend propio compruebe que la
 * llamada viene del gateway y no de cualquiera que conozca la URL.
 */

import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import {
  scopeAllowed,
  identidadComoCabeceras,
  type IdentidadUsuario,
} from "./scopes";
import { registrarToolCall } from "./audit";
import { decrypt } from "./crypto";
import type { ToolConApiImportada } from "./apps";

/** Tiempo máximo de espera por herramienta (evita colgar la respuesta). */
const TOOL_TIMEOUT_MS = 10_000;

/** Métodos que no llevan cuerpo: sus parámetros van todos por query string. */
const SIN_CUERPO = new Set(["GET", "DELETE"]);

/** Sustituye `{clave}` en la ruta y separa lo que queda para query/cuerpo. */
function separarPathDeResto(
  endpoint: string,
  input: Record<string, unknown>,
): { url: string; resto: Record<string, unknown> } {
  const resto = { ...input };
  const url = endpoint.replace(/\{([^}]+)\}/g, (_, clave: string) => {
    const valor = resto[clave];
    delete resto[clave];
    return encodeURIComponent(String(valor ?? ""));
  });
  return { url, resto };
}

/** Cabecera de autenticación guardada al importar ("Nombre: valor" cifrado). */
function cabeceraDeAuth(authCipher: string | null): Record<string, string> {
  if (!authCipher) return {};
  try {
    const plano = decrypt(authCipher);
    const corte = plano.indexOf(":");
    if (corte < 1) return {};
    return { [plano.slice(0, corte).trim()]: plano.slice(corte + 1).trim() };
  } catch {
    return {}; // clave maestra cambiada: se llama sin esa cabecera
  }
}

export function buildTools(
  appTools: ToolConApiImportada[],
  toolSecret?: string | null,
  usuario?: IdentidadUsuario,
): ToolSet {
  const tools: ToolSet = {};

  const utilizables = appTools.filter((t) => {
    if (!t.enabled || !scopeAllowed(usuario?.scopes, t.requiredScope)) {
      return false; // control duro por rol: ni existe para el modelo
    }
    // El candado de solo-lectura de la API importada: aunque alguien la haya
    // marcado activa, si el grupo está en modo lectura no se ofrece nada que
    // no sea GET.
    if (t.apiImportada?.soloLectura && t.method !== "GET") return false;
    return true;
  });

  for (const t of utilizables) {
    let parsedSchema: unknown;
    try {
      parsedSchema = JSON.parse(t.schema);
    } catch {
      continue; // Schema inválido → se ignora esta tool (no rompe el chat)
    }

    const esImportada = Boolean(t.apiImportadaId);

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
            ...identidadComoCabeceras(usuario),
          };

          let url = t.endpoint;
          let body: string | undefined;

          if (esImportada) {
            Object.assign(headers, cabeceraDeAuth(t.apiImportada?.authCipher ?? null));
            const { url: conRuta, resto } = separarPathDeResto(
              t.endpoint,
              input as Record<string, unknown>,
            );
            if (SIN_CUERPO.has(t.method)) {
              const qs = new URLSearchParams();
              for (const [k, v] of Object.entries(resto)) {
                if (v !== undefined) qs.set(k, String(v));
              }
              const query = qs.toString();
              url = query ? `${conRuta}${conRuta.includes("?") ? "&" : "?"}${query}` : conRuta;
            } else {
              headers["Content-Type"] = "application/json";
              url = conRuta;
              body = JSON.stringify(resto);
            }
          } else {
            // Herramienta manual: comportamiento de siempre, sin tocar.
            headers["Content-Type"] = "application/json";
            if (toolSecret) headers["x-tool-secret"] = toolSecret;
            body = JSON.stringify({ args: input });
          }

          const res = await fetch(url, {
            method: esImportada ? t.method : "POST",
            headers,
            ...(body !== undefined ? { body } : {}),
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
