/**
 * Prueba del cliente MCP contra un servidor real, sin Next ni puerto 3000.
 *
 * Levanta dos servidores MCP de mentira:
 *   A) responde en JSON plano y usa Mcp-Session-Id
 *   B) responde en SSE y NO usa sesión
 * Así se cubren los dos caminos que exige la especificación.
 */

import http from "http";
import { ClienteMcp } from "../src/lib/mcp-client";

const TOOLS = [
  {
    name: "consultar_stock",
    description: "Devuelve el stock de un producto.",
    inputSchema: {
      type: "object",
      properties: { sku: { type: "string" } },
      required: ["sku"],
    },
  },
];

type Modo = "json" | "sse";

function servidor(modo: Modo, usaSesion: boolean) {
  const visto: { cabeceras: Record<string, string>[]; metodos: string[] } = {
    cabeceras: [],
    metodos: [],
  };

  const srv = http.createServer((req, res) => {
    if (req.method === "DELETE") {
      visto.metodos.push("DELETE");
      res.writeHead(200).end();
      return;
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const msg = JSON.parse(body || "{}");
      visto.metodos.push(msg.method);
      visto.cabeceras.push(req.headers as Record<string, string>);

      // Notificación → 202 sin cuerpo
      if (msg.id === undefined) {
        res.writeHead(202).end();
        return;
      }

      let result: unknown;
      if (msg.method === "initialize") {
        result = {
          protocolVersion: "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "mock", version: "1" },
        };
      } else if (msg.method === "tools/list") {
        result = { tools: TOOLS };
      } else if (msg.method === "tools/call") {
        result = {
          content: [
            {
              type: "text",
              text: JSON.stringify({ sku: msg.params.arguments.sku, stock: 42 }),
            },
          ],
        };
      } else {
        res.writeHead(200, { "Content-Type": "application/json" }).end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id,
            error: { code: -32601, message: "método desconocido" },
          }),
        );
        return;
      }

      const rpc = JSON.stringify({ jsonrpc: "2.0", id: msg.id, result });
      const cabeceras: Record<string, string> = {};
      if (usaSesion && msg.method === "initialize") {
        cabeceras["Mcp-Session-Id"] = "sesion-123";
      }

      if (modo === "json") {
        res.writeHead(200, { ...cabeceras, "Content-Type": "application/json" });
        res.end(rpc);
      } else {
        // SSE: notificación de ruido antes de la respuesta, como permite la spec
        res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream" });
        res.write(`data: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/message" })}\n\n`);
        res.write(`data: ${rpc}\n\n`);
        res.end();
      }
    });
  });
  return { srv, visto };
}

function escuchar(srv: http.Server, puerto: number) {
  return new Promise<void>((r) => srv.listen(puerto, "127.0.0.1", r));
}

(async () => {
  let fallos = 0;
  const ok = (c: boolean, m: string) => {
    console.log(`${c ? "OK  " : "FALLA"}  ${m}`);
    if (!c) fallos++;
  };

  /* ---------- A: JSON + sesión ---------- */
  const a = servidor("json", true);
  await escuchar(a.srv, 39001);
  const ca = new ClienteMcp("http://127.0.0.1:39001/mcp", {
    Authorization: "Bearer secreto",
  });
  await ca.iniciar();
  const toolsA = await ca.listarTools();
  ok(toolsA.length === 1 && toolsA[0].name === "consultar_stock", "JSON: descubre la herramienta");

  const rA = (await ca.llamarTool("consultar_stock", { sku: "X1" })) as { stock: number };
  ok(rA.stock === 42, "JSON: la llamada devuelve el resultado parseado");

  const trasInit = a.visto.cabeceras[a.visto.cabeceras.length - 1];
  ok(trasInit["mcp-session-id"] === "sesion-123", "JSON: repite el Mcp-Session-Id");
  ok(trasInit["mcp-protocol-version"] === "2025-06-18", "JSON: manda MCP-Protocol-Version");
  ok(String(trasInit["accept"]).includes("text/event-stream"), "JSON: Accept incluye SSE");
  ok(trasInit["authorization"] === "Bearer secreto", "JSON: envía la cabecera de auth");
  ok(a.visto.metodos.includes("notifications/initialized"), "JSON: completa el handshake");

  await ca.cerrar();
  ok(a.visto.metodos.includes("DELETE"), "JSON: cierra la sesión con DELETE");

  /* ---------- B: SSE, sin sesión ---------- */
  const b = servidor("sse", false);
  await escuchar(b.srv, 39002);
  const cb = new ClienteMcp("http://127.0.0.1:39002/mcp");
  await cb.iniciar();
  const toolsB = await cb.listarTools();
  ok(toolsB.length === 1, "SSE: descubre la herramienta");
  const rB = (await cb.llamarTool("consultar_stock", { sku: "Y2" })) as { sku: string };
  ok(rB.sku === "Y2", "SSE: ignora el ruido y coge la respuesta correcta");
  await cb.cerrar();

  /* ---------- C: servidor caído ---------- */
  const cc = new ClienteMcp("http://127.0.0.1:39099/mcp");
  let cayo = false;
  try {
    await cc.iniciar();
  } catch {
    cayo = true;
  }
  ok(cayo, "Servidor caído: lanza error en vez de colgarse");

  /* ---------- D: loadMcpTools, que es lo que ve el chat ---------- */
  const { loadMcpTools, cerrarClientes } = await import("../src/lib/mcp");
  const srv = (id: string, url: string, enabled = true) =>
    ({
      id,
      appId: "app",
      name: id,
      url,
      transport: "http",
      authCipher: null,
      enabled,
      createdAt: new Date(),
    }) as Parameters<typeof loadMcpTools>[0][number];

  const r1 = await loadMcpTools([
    srv("uno", "http://127.0.0.1:39001/mcp"),
    srv("caido", "http://127.0.0.1:39099/mcp"),
    srv("apagado", "http://127.0.0.1:39001/mcp", false),
  ]);
  ok("consultar_stock" in r1.tools, "loadMcpTools: expone la herramienta descubierta");
  ok(r1.fallos.length === 1 && r1.fallos[0].name === "caido", "loadMcpTools: aísla el servidor caído");
  ok(r1.clients.length === 1, "loadMcpTools: ignora los servidores desactivados");

  // Ejecuta la tool tal y como lo haría el modelo.
  const tool = r1.tools["consultar_stock"];
  const salida = (await tool.execute!({ sku: "Z9" }, {
    toolCallId: "t1",
    messages: [],
  })) as { stock: number };
  ok(salida.stock === 42, "loadMcpTools: el modelo puede ejecutarla");
  await cerrarClientes(r1.clients);

  // Colisión de nombres con una herramienta REST ya existente.
  const r2 = await loadMcpTools([srv("tienda", "http://127.0.0.1:39001/mcp")], [
    "consultar_stock",
  ]);
  ok(
    "tienda_consultar_stock" in r2.tools && !("consultar_stock" in r2.tools),
    "loadMcpTools: renombra si el nombre ya está ocupado",
  );
  await cerrarClientes(r2.clients);

  a.srv.close();
  b.srv.close();
  console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
  process.exit(fallos === 0 ? 0 : 1);
})();
