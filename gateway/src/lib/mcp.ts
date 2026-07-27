/**
 * Herramientas dinámicas por MCP (F5).
 *
 * Diferencia con `tools.ts`:
 *   - AppTool  → tú declaras cada herramienta a mano (nombre, schema, endpoint).
 *   - MCP      → registras UNA url; el gateway se conecta en cada conversación,
 *                pregunta qué herramientas hay y se las ofrece al modelo.
 *
 * Es decir: si tu app añade una herramienta nueva en su servidor MCP, el
 * agente la ve sin que toques nada en el panel.
 *
 * Reglas que se respetan aquí:
 *   - Un servidor caído NO puede tumbar el chat: cada conexión va con su
 *     tiempo límite y su try/catch, y si falla simplemente no aporta tools.
 *   - Las sesiones hay que cerrarlas al terminar (`cerrarClientes`).
 *   - Si dos servidores exponen una herramienta con el mismo nombre, se
 *     antepone el nombre del servidor para que el modelo las distinga.
 */

import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import type { AppMcpServer } from "@prisma/client";
import { ClienteMcp } from "./mcp-client";
import { decrypt } from "./crypto";

export type ResultadoMcp = {
  tools: ToolSet;
  clients: ClienteMcp[];
  /** Servidores que no respondieron, para poder avisar en el panel. */
  fallos: { name: string; error: string }[];
};

/**
 * La cabecera de auth se guarda cifrada como "Nombre: valor".
 * Devuelve {} si no hay, o si no se puede descifrar (clave maestra cambiada).
 */
function cabeceras(srv: AppMcpServer): Record<string, string> {
  if (!srv.authCipher) return {};
  try {
    const plano = decrypt(srv.authCipher);
    const sep = plano.indexOf(":");
    if (sep < 1) return {};
    return { [plano.slice(0, sep).trim()]: plano.slice(sep + 1).trim() };
  } catch {
    return {};
  }
}

/** Conecta con un servidor y devuelve el cliente ya inicializado. */
export async function conectar(srv: AppMcpServer): Promise<ClienteMcp> {
  const c = new ClienteMcp(srv.url, cabeceras(srv));
  await c.iniciar();
  return c;
}

/**
 * Convierte una herramienta MCP en una del AI SDK.
 *
 * Se usa `dynamicTool` porque el schema solo se conoce en tiempo de ejecución
 * —es justo la gracia de MCP— y `jsonSchema()` lo acepta tal cual.
 */
function comoToolDelSdk(
  cliente: ClienteMcp,
  def: { name: string; description?: string; inputSchema?: unknown },
) {
  const esquema = def.inputSchema ?? { type: "object", properties: {} };
  return dynamicTool({
    description: def.description ?? `Herramienta MCP '${def.name}'.`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    inputSchema: jsonSchema(esquema as any),
    execute: async (input) => {
      try {
        return await cliente.llamarTool(def.name, input);
      } catch (e) {
        // Devolver el error al modelo en vez de lanzar: así puede explicárselo
        // al usuario o intentar otra cosa, y la respuesta no se corta.
        return {
          error: `Fallo llamando '${def.name}': ${
            e instanceof Error ? e.message : String(e)
          }`,
        };
      }
    },
  });
}

/**
 * Reúne las herramientas de todos los servidores MCP activos de la app.
 *
 * `yaUsados` son los nombres que ya ocupan las herramientas REST: si un
 * servidor MCP trae una que se llama igual, se le pone prefijo en vez de
 * pisarla.
 */
export async function loadMcpTools(
  servers: AppMcpServer[],
  yaUsados: string[] = [],
): Promise<ResultadoMcp> {
  const activos = servers.filter((s) => s.enabled);
  if (activos.length === 0) return { tools: {}, clients: [], fallos: [] };

  const tools: ToolSet = {};
  const clients: ClienteMcp[] = [];
  const fallos: { name: string; error: string }[] = [];
  const ocupados = new Set(yaUsados);

  // En paralelo: un servidor lento no debe retrasar a los demás.
  const resultados = await Promise.allSettled(
    activos.map(async (srv) => {
      const cliente = await conectar(srv);
      return { srv, cliente, defs: await cliente.listarTools() };
    }),
  );

  resultados.forEach((r, i) => {
    if (r.status === "rejected") {
      fallos.push({
        name: activos[i].name,
        error: r.reason instanceof Error ? r.reason.message : String(r.reason),
      });
      return;
    }
    const { srv, cliente, defs } = r.value;
    clients.push(cliente);
    for (const def of defs) {
      const clave = ocupados.has(def.name) ? `${srv.name}_${def.name}` : def.name;
      ocupados.add(clave);
      tools[clave] = comoToolDelSdk(cliente, def);
    }
  });

  return { tools, clients, fallos };
}

/**
 * Cierra las sesiones. Hay que llamarlo SIEMPRE al terminar la respuesta,
 * si no se acumulan sesiones abiertas contra los servidores de las apps.
 */
export async function cerrarClientes(clients: ClienteMcp[]): Promise<void> {
  await Promise.allSettled(clients.map((c) => c.cerrar()));
}

/**
 * Prueba de conexión para el panel: se conecta, lista lo que hay y cierra.
 * No deja nada abierto ni toca la conversación.
 */
export async function probarServidor(srv: AppMcpServer): Promise<{
  ok: boolean;
  error?: string;
  tools: { name: string; description: string }[];
}> {
  let cliente: ClienteMcp | null = null;
  try {
    cliente = await conectar(srv);
    const defs = await cliente.listarTools();
    return {
      ok: true,
      tools: defs.map((t) => ({ name: t.name, description: t.description ?? "" })),
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      tools: [],
    };
  } finally {
    if (cliente) await cliente.cerrar();
  }
}
