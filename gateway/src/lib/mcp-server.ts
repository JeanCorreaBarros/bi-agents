/**
 * Mini-servidor MCP (F8): convierte una lista de herramientas en un endpoint
 * MCP "Streamable HTTP" (JSON-RPC 2.0), compatible con el cliente propio
 * (`mcp-client.ts`) y con cualquier cliente MCP estándar.
 *
 * Sin estado: no usa Mcp-Session-Id. Cada petición se atiende sola, así que
 * funciona igual con una instancia o con varias.
 *
 * Se usa para los MCPs INTEGRADOS del gateway (archivos, excel, word…): en el
 * panel se dan de alta como cualquier otro servidor MCP, apuntando al propio
 * gateway, y se les puede poner "Permiso requerido" igual que a los externos.
 */

const VERSION_PROTOCOLO = "2025-06-18";

export type McpToolServidor = {
  name: string;
  description: string;
  inputSchema: unknown;
  /** Ejecuta la herramienta. Lo que devuelva se manda como structuredContent. */
  run: (
    args: Record<string, unknown>,
    ctx: {
      userKey: string;
      scopes: string[];
      /** Cabeceras de ESTA petición (p. ej. credenciales de un proveedor). */
      headers: Headers;
    },
  ) => Promise<unknown>;
};

type PeticionRpc = {
  jsonrpc?: string;
  id?: number | string;
  method?: string;
  params?: { name?: string; arguments?: Record<string, unknown> };
};

const respuesta = (id: number | string, result: unknown) =>
  Response.json({ jsonrpc: "2.0", id, result });

const errorRpc = (id: number | string | null, code: number, message: string) =>
  Response.json({ jsonrpc: "2.0", id, error: { code, message } });

/**
 * Crea el handler POST de un endpoint MCP.
 *
 * `nombre` identifica el servidor en el handshake. Las herramientas reciben
 * la identidad del usuario (x-user-key / x-user-scopes) que el gateway
 * reenvía en cada petición MCP — así pueden separar archivos por usuario o
 * re-validar permisos.
 */
export function crearServidorMcp(
  nombre: string,
  tools: McpToolServidor[],
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    let body: PeticionRpc;
    try {
      body = (await req.json()) as PeticionRpc;
    } catch {
      return errorRpc(null, -32700, "JSON inválido");
    }

    const { id, method, params } = body;

    // Notificaciones (sin id): se aceptan y no llevan cuerpo de respuesta.
    if (id === undefined) return new Response(null, { status: 202 });

    if (method === "initialize") {
      return respuesta(id, {
        protocolVersion: VERSION_PROTOCOLO,
        capabilities: { tools: {} },
        serverInfo: { name: `gateway-mcp-${nombre}`, version: "1.0.0" },
      });
    }

    if (method === "tools/list") {
      return respuesta(id, {
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      });
    }

    if (method === "tools/call") {
      const tool = tools.find((t) => t.name === params?.name);
      if (!tool) {
        return errorRpc(id, -32602, `Herramienta desconocida: ${params?.name}`);
      }
      const ctx = {
        userKey: (req.headers.get("x-user-key") ?? "").trim(),
        scopes: (req.headers.get("x-user-scopes") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        headers: req.headers,
      };
      try {
        const r = await tool.run(params?.arguments ?? {}, ctx);
        return respuesta(id, {
          content: [{ type: "text", text: JSON.stringify(r) }],
          structuredContent: r,
        });
      } catch (e) {
        return respuesta(id, {
          content: [
            {
              type: "text",
              text: e instanceof Error ? e.message : String(e),
            },
          ],
          isError: true,
        });
      }
    }

    return errorRpc(id, -32601, `Método no soportado: ${method}`);
  };
}
