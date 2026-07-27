/**
 * Servidor MCP MOCK para probar F5 sin montar uno de verdad.
 *
 * Implementa el mínimo del transporte "Streamable HTTP": initialize,
 * notifications/initialized, tools/list y tools/call. Sirve para dar de alta
 * un servidor en /admin apuntando aquí y ver el flujo entero:
 *
 *   URL: http://localhost:3000/api/mock/mcp
 *
 * Expone dos herramientas de ejemplo. Fíjate en que NO hay que declararlas en
 * el panel: el agente las descubre al conectarse. Si añades una tercera aquí,
 * aparece sola en la siguiente conversación.
 */
export const runtime = "nodejs";

const TOOLS = [
  {
    name: "consultar_inventario",
    description:
      "Consulta cuántas unidades quedan de un producto. Úsala cuando pregunten por disponibilidad o stock.",
    inputSchema: {
      type: "object",
      properties: {
        sku: { type: "string", description: "Código del producto" },
      },
      required: ["sku"],
    },
  },
  {
    name: "estado_envio",
    description:
      "Devuelve el estado de un envío por su número de guía. Úsala cuando pregunten dónde va su pedido.",
    inputSchema: {
      type: "object",
      properties: {
        guia: { type: "string", description: "Número de guía" },
      },
      required: ["guia"],
    },
  },
];

function rpc(id: unknown, result: unknown) {
  return Response.json({ jsonrpc: "2.0", id, result });
}

export async function POST(req: Request) {
  const msg = await req.json().catch(() => null);
  if (!msg) return new Response("JSON inválido", { status: 400 });

  // Notificación: sin id, se responde 202 sin cuerpo.
  if (msg.id === undefined) return new Response(null, { status: 202 });

  switch (msg.method) {
    case "initialize":
      return rpc(msg.id, {
        protocolVersion: "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "mock-mcp-gateway", version: "1.0.0" },
      });

    case "tools/list":
      return rpc(msg.id, { tools: TOOLS });

    case "tools/call": {
      const nombre = msg.params?.name;
      const args = msg.params?.arguments ?? {};
      let datos: unknown;

      if (nombre === "consultar_inventario") {
        datos = { sku: args.sku, unidades: 17, almacen: "Bogotá" };
      } else if (nombre === "estado_envio") {
        datos = { guia: args.guia, estado: "en reparto", entrega: "mañana" };
      } else {
        return rpc(msg.id, {
          content: [{ type: "text", text: `No existe la herramienta '${nombre}'.` }],
          isError: true,
        });
      }

      return rpc(msg.id, {
        content: [{ type: "text", text: JSON.stringify(datos) }],
        structuredContent: datos,
      });
    }

    default:
      return Response.json({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32601, message: `Método no soportado: ${msg.method}` },
      });
  }
}

/** El cliente manda DELETE al cerrar. Este mock no guarda sesión. */
export async function DELETE() {
  return new Response(null, { status: 200 });
}
