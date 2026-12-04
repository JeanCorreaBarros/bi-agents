/**
 * El motor del chat, compartido por todas las formas de hablar con un agente.
 *
 * Hoy lo usan dos entradas:
 *   - `/api/chat`            → texto plano, la que consume el widget
 *   - `/v1/chat/completions` → formato de OpenAI, para apps de terceros
 *
 * Está aquí y no dentro de una ruta por una razón concreta: `/api/agent-demo`
 * reimplementó el chat por su cuenta y se quedó sin MCP, sin moderación y sin
 * respaldo sin que nadie se diera cuenta. Con una sola implementación, lo que
 * se arregla vale para todas las entradas.
 *
 * Devuelve SIEMPRE texto: quien llama decide cómo envolverlo (texto plano,
 * SSE al estilo OpenAI, JSON…).
 */

import { streamText, stepCountIs, type ModelMessage } from "ai";
import {
  type AppWithKeys,
  type Provider,
  type UsuarioVerificado,
  resolveApiKey,
  resolveApiKeyFor,
  buildSystem,
  sanitizeMessages,
} from "./apps";
import { getModel } from "./providers";
import { buildTools } from "./tools";
import { loadMcpTools, cerrarClientes } from "./mcp";
import { herramientaDeConsulta } from "./consultas";
import { planDeEmpresa } from "./funciones-plan";
import { streamConRespaldo, type Intento } from "./chat-stream";
import { clasificarFallo } from "./provider-errors";
import { revisarEntrada, revisarSalida, textoDelUltimoMensaje } from "./moderation";
import { logUsage } from "./usage";
import { log, cronometro } from "./log";
import {
  abrirConversacion,
  guardarMensaje,
  contextoPrevio,
  limpiarCaducadas,
} from "./history";

export type EntradaChat = {
  app: AppWithKeys;
  /** Mensajes que manda el cliente. El último es el nuevo. */
  messages: unknown[];
  /** Estado que envía la app para inyectar en el prompt (F2). */
  context?: unknown;
  /** Quién habla, para el historial (F8). Vacío = no se guarda. */
  userKey?: string;
  /** Identidad y permisos verificados por el servidor de la app (roles). */
  usuario?: UsuarioVerificado;
  /**
   * Instrucciones extra que la app host añade a ESTA petición (cabecera
   * `x-app-instructions`, puesta por su servidor). Se suman al final del
   * prompt del agente, sin reemplazarlo — ver buildSystem.
   */
  instruccionesApp?: string;
  /** Conversación que se continúa (F8). */
  conversationId?: string | null;
  /** Identificador para seguir la petición por los logs. */
  traza: string;
};

export type SalidaChat =
  | {
      ok: false;
      /** Motivo para el log; NO se le enseña al usuario. */
      motivo?: string;
      /** Qué ve el usuario. */
      mensaje: string;
      status: number;
    }
  | {
      ok: true;
      stream: ReadableStream<Uint8Array>;
      /** Conversación en la que quedó, si el historial está activo. */
      conversationId: string | null;
      /** Modelo con el que se respondió, para informarlo al cliente. */
      model: string;
    };

/**
 * Prepara y ejecuta una respuesta del agente.
 *
 * Los rechazos (sin clave, moderación) vuelven como `ok: false` en vez de
 * lanzar: cada entrada decide si eso es un 400, un 200 con el texto dentro, o
 * un error con el formato de OpenAI.
 */
export async function ejecutarChat(e: EntradaChat): Promise<SalidaChat> {
  const { app, messages, context, traza } = e;
  const medir = cronometro();

  let apiKey: string | null;
  try {
    apiKey = resolveApiKey(app);
  } catch {
    // La clave existe pero no se puede descifrar: ENCRYPTION_KEY cambió desde
    // que se guardó. Sin esto el chat respondía un 500 vacío.
    return {
      ok: false,
      status: 400,
      motivo: "clave ilegible",
      mensaje:
        `La key de '${app.provider}' de la app '${app.slug}' no se puede descifrar ` +
        `(cambió ENCRYPTION_KEY). Vuelve a pegarla en el panel.`,
    };
  }
  if (!apiKey) {
    return {
      ok: false,
      status: 400,
      motivo: "sin clave de proveedor",
      mensaje: `La app '${app.slug}' no tiene key para el proveedor '${app.provider}'.`,
    };
  }

  // La moderación de OpenAI es gratuita y sirve aunque el agente hable con
  // Claude, siempre que la app tenga una clave de OpenAI guardada.
  const keyOpenAI = resolveApiKeyFor(app, "openai");

  // --- Moderación de entrada: antes de gastar un solo token ---
  const entrada = textoDelUltimoMensaje(messages);
  const vEntrada = await revisarEntrada(app, entrada, keyOpenAI, traza);
  if (!vEntrada.permitido) {
    log.warn("entrada_bloqueada", {
      traza,
      app: app.slug,
      motivo: vEntrada.motivo,
      ms: medir(),
    });
    return {
      ok: false,
      status: 200,
      motivo: vEntrada.motivo,
      mensaje: vEntrada.mensaje ?? "No puedo ayudarte con eso.",
    };
  }

  // --- Historial (F8) ---
  //
  // Con historial activo, la BASE DE DATOS manda: el hilo se reconstruye desde
  // ella y del cuerpo solo se toma el mensaje nuevo. Si se juntaran las dos
  // listas, los mensajes de esta misma pestaña saldrían dos veces (una del
  // cliente y otra del historial) y el modelo se confundiría.
  const conv = await abrirConversacion(
    app,
    e.userKey ?? "",
    e.conversationId ?? null,
    entrada,
  );
  const previos = conv ? await contextoPrevio(conv) : [];
  await guardarMensaje(conv, "user", entrada);

  // Se conserva el último mensaje tal cual (puede llevar una imagen adjunta).
  const hilo = conv ? [...previos, messages[messages.length - 1]] : messages;
  const safeMessages = sanitizeMessages(
    app,
    hilo as ModelMessage[],
  ) as ModelMessage[];

  // Herramientas declaradas a mano (F2) + las que descubren los servidores
  // MCP en este mismo momento (F5). Si un servidor MCP está caído, devuelve
  // el fallo pero no impide responder.
  //
  // La identidad del usuario decide QUÉ herramientas se ofrecen (las que
  // exigen un permiso que no trae, se filtran) y viaja al ejecutarlas para
  // que la app re-valide.
  const identidad = e.usuario
    ? { userKey: e.userKey ?? "", scopes: e.usuario.scopes }
    : undefined;
  // Solo lo que incluye el plan de la empresa: si baja de plan, sus
  // herramientas, MCP y consultas dejan de ofrecerse aunque sigan guardadas.
  const incluye = (await planDeEmpresa(app.empresaId)).funciones;
  const restTools = incluye.includes("herramientas")
    ? buildTools(app.tools, app.toolSecret, identidad)
    : {};
  const mcp = await loadMcpTools(
    incluye.includes("mcp") ? app.mcpServers : [],
    Object.keys(restTools),
    identidad,
  );
  for (const f of mcp.fallos) {
    log.warn("mcp_sin_respuesta", { traza, app: app.slug, servidor: f.name });
  }

  // Consultas a otros agentes de la empresa, si el panel las permite.
  const consulta = incluye.includes("consultas")
    ? await herramientaDeConsulta(app, { userKey: e.userKey, traza })
    : {};
  const tools = { ...restTools, ...mcp.tools, ...consulta };
  const system = buildSystem(app, context, e.usuario, e.instruccionesApp);

  /** Un intento contra un proveedor concreto. */
  const intento = (provider: string, model: string, key: string): Intento => ({
    etiqueta: `${provider}/${model}`,
    abrir: () =>
      streamText({
        model: getModel(provider as Provider, model, key),
        system,
        temperature: app.temperature,
        // Tope duro de salida. Es una red de seguridad contra respuestas
        // desbocadas; la brevedad de verdad la da el estilo en el prompt.
        ...(app.maxOutputTokens > 0
          ? { maxOutputTokens: app.maxOutputTokens }
          : {}),
        messages: safeMessages,
        tools,
        stopWhen: stepCountIs(6), // permite tool call → resultado → respuesta
        onFinish: async ({ totalUsage }) => {
          log.info("chat_ok", {
            traza,
            app: app.slug,
            proveedor: provider,
            modelo: model,
            tokens: totalUsage?.totalTokens ?? 0,
            ms: medir(),
          });
          if (!app.showUsage) return; // contador solo si está activo (dev)
          try {
            await logUsage(app.id, totalUsage, e.userKey);
          } catch {
            /* no romper la respuesta por un fallo de logging */
          }
        },
      }).textStream,
  });

  const intentos: Intento[] = [intento(app.provider, app.model, apiKey)];

  // Proveedor de respaldo: solo si está configurado y tiene su propia clave.
  if (app.fallbackProvider && app.fallbackModel) {
    const keyResp = resolveApiKeyFor(app, app.fallbackProvider);
    if (keyResp) {
      intentos.push(intento(app.fallbackProvider, app.fallbackModel, keyResp));
    } else {
      log.warn("respaldo_sin_clave", {
        traza,
        app: app.slug,
        proveedor: app.fallbackProvider,
      });
    }
  }

  // Filtrar la salida obliga a retenerla: no se puede quitar algo que ya se
  // envió. Solo se hace si hay algo que filtrar.
  const hayFiltroSalida =
    Boolean(app.moderationBlocklist?.trim()) || (app.moderation && !!keyOpenAI);

  const stream = streamConRespaldo({
    intentos,
    bufferizar: hayFiltroSalida,
    revisarSalida: (texto) => revisarSalida(app, texto, keyOpenAI, traza),
    esReintentable: (err) => clasificarFallo(err).reintentable,
    mensajeDeFallo: (err) => clasificarFallo(err).mensaje,
    alFallo: (etiqueta, err, quedanIntentos) => {
      const f = clasificarFallo(err);
      log.error("chat_fallo", {
        traza,
        app: app.slug,
        intento: etiqueta,
        tipo: f.tipo,
        detalle: f.detalle,
        respaldo: quedanIntentos,
        ms: medir(),
      });
    },
    alBloquearSalida: () =>
      log.warn("salida_bloqueada", { traza, app: app.slug, ms: medir() }),
    // Se guarda lo que el usuario acabó viendo, no lo que el modelo generó:
    // si la moderación cambió la respuesta, el historial debe coincidir con
    // la conversación real.
    alTextoFinal: (texto) => guardarMensaje(conv, "assistant", texto),
    // Las sesiones MCP se cierran pase lo que pase, incluso si el proveedor
    // reventó a mitad de camino.
    alTerminar: async () => {
      await cerrarClientes(mcp.clients);
      // Limpieza oportunista: así la retención se aplica sin montar un cron.
      limpiarCaducadas(app).catch(() => {});
    },
  });

  return { ok: true, stream, conversationId: conv, model: app.model };
}
