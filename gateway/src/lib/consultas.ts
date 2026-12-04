/**
 * Consultas entre agentes.
 *
 * En el panel, cada agente puede tener una lista de compañeros de su MISMA
 * empresa a los que puede preguntar (campo `consultables`). Si la tiene, en el
 * chat recibe la herramienta `consultar_agente`: el modelo decide cuándo le
 * hace falta otra área ("pregúntale a Valeria, la contable, el saldo de…").
 *
 * El agente consultado responde con SU prompt y SUS herramientas REST, como si
 * le hubieran escrito a él, pero:
 *   - no recibe a su vez `consultar_agente`: una consulta nunca encadena otra,
 *     así no hay bucles ni cascadas de gasto;
 *   - solo responde si está activo y es de la misma empresa (se comprueba
 *     aquí, al ejecutar, no solo al guardar la lista en el panel);
 *   - se audita como cualquier herramienta, y su consumo cuenta para él.
 */

import { dynamicTool, generateText, jsonSchema, stepCountIs, type ToolSet } from "ai";
import { prisma } from "./db";
import { type AppWithKeys, type Provider, buildSystem, resolveApiKey } from "./apps";
import { getModel } from "./providers";
import { buildTools } from "./tools";
import { registrarToolCall } from "./audit";
import { logUsage } from "./usage";
import { log } from "./log";

/** Ids guardados como texto separado por comas. */
export function leerConsultables(v: string | null | undefined): string[] {
  return (v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

const TIEMPO_MAX_MS = 60_000;
const MAX_PREGUNTA = 4000;

/**
 * La herramienta `consultar_agente` para `app`, o un objeto vacío si no puede
 * consultar a nadie (lista vacía, o todos los compañeros apagados).
 */
export async function herramientaDeConsulta(
  app: AppWithKeys,
  opciones: { userKey?: string; traza: string },
): Promise<ToolSet> {
  const ids = leerConsultables(app.consultables);
  if (!ids.length || !app.empresaId) return {};

  const companeros = await prisma.app.findMany({
    where: { id: { in: ids }, empresaId: app.empresaId, active: true },
    select: { id: true, slug: true, name: true, rol: true },
  });
  if (!companeros.length) return {};

  const lista = companeros
    .map((c) => `- ${c.slug}: ${c.name}${c.rol ? ` (${c.rol})` : ""}`)
    .join("\n");

  return {
    consultar_agente: dynamicTool({
      description:
        "Pregunta a otro agente de tu empresa cuando la consulta es de su área o necesitas " +
        "información que él maneja. Escribe la pregunta completa y con contexto: no ve " +
        "esta conversación. Agentes disponibles:\n" +
        lista,
      inputSchema: jsonSchema({
        type: "object",
        properties: {
          agente: {
            type: "string",
            enum: companeros.map((c) => c.slug),
            description: "Identificador del agente al que preguntas.",
          },
          pregunta: { type: "string", description: "La pregunta, con todo el contexto que necesite." },
        },
        required: ["agente", "pregunta"],
        additionalProperties: false,
      }),
      execute: async (input) => {
        const { agente, pregunta } = (input ?? {}) as { agente?: string; pregunta?: string };
        const inicio = Date.now();
        const auditar = (ok: boolean) =>
          registrarToolCall({
            appId: app.id,
            userKey: opciones.userKey,
            tool: "consultar_agente",
            args: { agente, pregunta: String(pregunta ?? "").slice(0, 300) },
            ok,
            ms: Date.now() - inicio,
          });

        const elegido = companeros.find((c) => c.slug === agente);
        if (!elegido || !pregunta?.trim()) {
          auditar(false);
          return { error: "Ese agente no está disponible para consultas." };
        }

        // Se vuelve a cargar entero y a comprobar: entre que se armó la lista
        // y ahora pudieron apagarlo o moverlo.
        const destino = (await prisma.app.findFirst({
          where: { id: elegido.id, empresaId: app.empresaId, active: true },
          include: { apiKeys: true, tools: { include: { apiImportada: { select: { authCipher: true, soloLectura: true } } } }, mcpServers: true },
        })) as AppWithKeys | null;
        if (!destino) {
          auditar(false);
          return { error: `${elegido.name} no está disponible ahora mismo.` };
        }

        let clave: string | null = null;
        try {
          clave = resolveApiKey(destino);
        } catch {
          clave = null;
        }
        if (!clave) {
          auditar(false);
          return { error: `${destino.name} no tiene configurada su clave de IA.` };
        }

        try {
          const r = await generateText({
            model: getModel(destino.provider as Provider, destino.model, clave),
            system:
              buildSystem(destino, undefined) +
              `\n\nTe escribe ${app.name}${app.rol ? ` (${app.rol})` : ""}, otro agente de tu empresa, ` +
              "para consultarte algo. Responde de forma concreta y breve, con los datos que tengas.",
            temperature: destino.temperature,
            messages: [{ role: "user", content: pregunta.slice(0, MAX_PREGUNTA) }],
            // Solo sus herramientas REST: sin MCP (abre conexiones) y, sobre
            // todo, sin consultar_agente, para que no se encadene.
            tools: buildTools(destino.tools, destino.toolSecret),
            stopWhen: stepCountIs(4),
            abortSignal: AbortSignal.timeout(TIEMPO_MAX_MS),
          });
          auditar(true);
          log.info("consulta_agente", {
            traza: opciones.traza,
            app: app.slug,
            consultado: destino.slug,
            tokens: r.totalUsage?.totalTokens ?? 0,
            ms: Date.now() - inicio,
          });
          if (destino.showUsage) logUsage(destino.id, r.totalUsage, opciones.userKey).catch(() => {});
          return { agente: destino.name, respuesta: r.text || "(no respondió nada)" };
        } catch (e) {
          auditar(false);
          log.warn("consulta_agente_fallo", {
            traza: opciones.traza,
            app: app.slug,
            consultado: destino.slug,
            detalle: String(e).slice(0, 200),
          });
          return { error: `No se pudo consultar a ${destino.name}.` };
        }
      },
    }),
  };
}
