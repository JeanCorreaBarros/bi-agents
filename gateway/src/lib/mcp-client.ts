/**
 * Cliente MCP mínimo sobre el transporte "Streamable HTTP".
 *
 * ¿Por qué propio y no `@ai-sdk/mcp`? Ese paquete exige la versión 6 del SDK
 * (provider-utils 4.x) y aquí estamos en la 5, que es la que está probada en
 * todo el gateway. Subir el SDK entero por esto arriesgaría el chat, las
 * herramientas y la proactividad. MCP sobre HTTP es JSON-RPC 2.0 y cabe en
 * este archivo, así que se implementa aquí y las herramientas se exponen con
 * `dynamicTool`, exactamente igual que las REST de `tools.ts`.
 *
 * Especificación seguida (2025-06-18):
 *   - POST único al endpoint, con Accept: application/json, text/event-stream
 *   - La respuesta puede venir como JSON o como stream SSE: hay que aceptar
 *     las dos.
 *   - Si el servidor devuelve `Mcp-Session-Id` al inicializar, se repite en
 *     todas las peticiones siguientes.
 *   - Tras la negociación se envía `MCP-Protocol-Version` en cada petición.
 *   - Al terminar, DELETE para cerrar la sesión (el servidor puede responder
 *     405 si no lo soporta; no es un error).
 */

const VERSION_PROTOCOLO = "2025-06-18";
const TIMEOUT_MS = 8_000;

export type McpToolDef = {
  name: string;
  description?: string;
  inputSchema?: unknown;
};

type RespuestaRpc = {
  id?: number | string;
  result?: unknown;
  error?: { code: number; message: string };
};

/** Resultado de `tools/call` según la especificación. */
type ResultadoTool = {
  content?: { type: string; text?: string }[];
  structuredContent?: unknown;
  isError?: boolean;
};

export class ClienteMcp {
  private sessionId: string | null = null;
  private versionNegociada: string | null = null;
  private siguienteId = 1;

  constructor(
    private readonly url: string,
    private readonly authHeaders: Record<string, string> = {},
  ) {}

  /** Cabeceras comunes a todas las peticiones. */
  private cabeceras(): Record<string, string> {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      // Obligatorio: el servidor elige si responde JSON o SSE.
      Accept: "application/json, text/event-stream",
      ...this.authHeaders,
    };
    if (this.sessionId) h["Mcp-Session-Id"] = this.sessionId;
    if (this.versionNegociada) h["MCP-Protocol-Version"] = this.versionNegociada;
    return h;
  }

  /**
   * Extrae la respuesta JSON-RPC del cuerpo, venga como JSON plano o dentro
   * de un stream SSE (bloques separados por línea en blanco, con `data:`).
   */
  private static leerCuerpo(texto: string, tipo: string, id: number): RespuestaRpc {
    if (!tipo.includes("text/event-stream")) {
      return JSON.parse(texto) as RespuestaRpc;
    }
    for (const bloque of texto.split(/\r?\n\r?\n/)) {
      const datos = bloque
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("\n");
      if (!datos) continue;
      try {
        const msg = JSON.parse(datos) as RespuestaRpc;
        // El servidor puede mandar notificaciones antes de la respuesta.
        if (msg.id === id) return msg;
      } catch {
        /* bloque que no es JSON: se ignora */
      }
    }
    throw new Error("El servidor MCP no devolvió respuesta para la petición.");
  }

  /** Envía una petición JSON-RPC y devuelve su `result`. */
  private async pedir(method: string, params?: unknown): Promise<unknown> {
    const id = this.siguienteId++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: this.cabeceras(),
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
        signal: ctrl.signal,
      });

      // Sesión caducada: el servidor la dio por terminada.
      if (res.status === 404 && this.sessionId) {
        this.sessionId = null;
        throw new Error("La sesión MCP caducó; vuelve a conectar.");
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      }

      // El id de sesión llega en la respuesta del initialize.
      const sid = res.headers.get("Mcp-Session-Id");
      if (sid) this.sessionId = sid;

      const cuerpo = ClienteMcp.leerCuerpo(
        await res.text(),
        res.headers.get("Content-Type") ?? "",
        id,
      );
      if (cuerpo.error) {
        throw new Error(`${method}: ${cuerpo.error.message}`);
      }
      return cuerpo.result;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Las notificaciones no llevan id y el servidor responde 202 sin cuerpo. */
  private async notificar(method: string): Promise<void> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      await fetch(this.url, {
        method: "POST",
        headers: this.cabeceras(),
        body: JSON.stringify({ jsonrpc: "2.0", method }),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /** Handshake: initialize + notifications/initialized. */
  async iniciar(): Promise<void> {
    const r = (await this.pedir("initialize", {
      protocolVersion: VERSION_PROTOCOLO,
      capabilities: {},
      clientInfo: { name: "agente-ia-gateway", version: "1.0.0" },
    })) as { protocolVersion?: string } | undefined;

    // Se usa la versión que diga el servidor, no la nuestra.
    this.versionNegociada = r?.protocolVersion ?? VERSION_PROTOCOLO;
    await this.notificar("notifications/initialized");
  }

  async listarTools(): Promise<McpToolDef[]> {
    const r = (await this.pedir("tools/list")) as { tools?: McpToolDef[] };
    return r?.tools ?? [];
  }

  /** Llama una herramienta y devuelve algo que el modelo pueda leer. */
  async llamarTool(name: string, args: unknown): Promise<unknown> {
    const r = (await this.pedir("tools/call", {
      name,
      arguments: args ?? {},
    })) as ResultadoTool;

    const texto = (r?.content ?? [])
      .filter((c) => c.type === "text" && c.text)
      .map((c) => c.text)
      .join("\n");

    if (r?.isError) {
      return { error: texto || `La herramienta '${name}' falló.` };
    }
    // `structuredContent` es más útil para el modelo si el servidor lo manda.
    if (r?.structuredContent !== undefined) return r.structuredContent;
    if (texto) {
      try {
        return JSON.parse(texto);
      } catch {
        return { result: texto };
      }
    }
    return { result: "sin contenido" };
  }

  /** Cierra la sesión. 405 significa que el servidor no lo permite: normal. */
  async cerrar(): Promise<void> {
    if (!this.sessionId) return;
    try {
      await fetch(this.url, { method: "DELETE", headers: this.cabeceras() });
    } catch {
      /* cerrar es best-effort */
    }
    this.sessionId = null;
  }
}
