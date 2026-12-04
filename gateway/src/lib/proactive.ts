/**
 * Motor de proactividad (F4).
 *
 * Cuando la app avisa de un evento, decide si vale la pena molestar al
 * usuario con una recomendación — y si sí, la redacta y la empuja al chat.
 *
 * Se filtra en dos niveles para no gastar tokens de más:
 *   1. REGLAS (barato): ¿hay una regla activa para este tipo de evento?
 *      + cooldown: ¿ya sugerimos algo de este tipo hace poco?
 *   2. LLM (caro): solo si pasó el filtro 1. El modelo puede decidir que NO
 *      amerita, devolviendo NO_SUGERIR.
 */

import { generateText } from "ai";
import { planIncluye } from "./funciones-plan";
import type { AppWithKeys } from "./apps";
import { resolveApiKey } from "./apps";
import { getModel } from "./providers";
import { prisma } from "./db";
import { publish } from "./bus";
import { logUsage } from "./usage";

/** Token que el modelo devuelve cuando el evento no merece interrumpir. */
const NO_SUGGEST = "NO_SUGERIR";

export type EventOutcome =
  | "sin_regla"
  | "cooldown"
  | "descartado"
  | "sugerido"
  | "error";

export type EventResult = {
  outcome: EventOutcome;
  message?: string;
  delivered?: number;
  detail?: string;
};

export async function handleEvent(
  app: AppWithKeys,
  type: string,
  payload: unknown,
  sessionKey: string | null,
): Promise<EventResult> {
  const record = async (outcome: EventOutcome) => {
    await prisma.appEvent
      .create({
        data: {
          appId: app.id,
          type,
          payload: JSON.stringify(payload ?? {}),
          sessionKey,
          outcome,
        },
      })
      .catch(() => null); // el log no debe romper el flujo
  };

  // --- Nivel 1: reglas (barato) ---

  if (!app.proactive || !(await planIncluye(app.empresaId, "proactividad"))) {
    await record("sin_regla");
    return { outcome: "sin_regla", detail: "La app tiene la proactividad desactivada." };
  }

  const rules = await prisma.proactiveRule.findMany({
    where: { appId: app.id, eventType: type, enabled: true },
  });
  const rule = rules[0];
  if (!rule) {
    await record("sin_regla");
    return { outcome: "sin_regla", detail: `No hay regla activa para '${type}'.` };
  }

  // Cooldown: evita repetir sugerencias del mismo tipo en ráfaga.
  const since = new Date(Date.now() - app.proactiveCooldownSec * 1000);
  const recent = await prisma.suggestion.findFirst({
    where: {
      appId: app.id,
      eventType: type,
      createdAt: { gte: since },
      ...(sessionKey ? { sessionKey } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    await record("cooldown");
    return {
      outcome: "cooldown",
      detail: `Ya se sugirió algo de '${type}' hace menos de ${app.proactiveCooldownSec}s.`,
    };
  }

  // --- Nivel 2: LLM (caro) — solo si pasó el filtro anterior ---

  const apiKey = resolveApiKey(app);
  if (!apiKey) {
    await record("error");
    return { outcome: "error", detail: "La app no tiene API key configurada." };
  }

  const system =
    `${app.systemPrompt}\n\n` +
    `Estás vigilando la aplicación en segundo plano. Acaba de ocurrir un evento y ` +
    `debes decidir si amerita interrumpir al usuario con una recomendación breve.\n\n` +
    `Criterio para este evento: ${rule.instruction}\n\n` +
    `Reglas de respuesta:\n` +
    `- Si NO aporta valor real, responde exactamente: ${NO_SUGGEST}\n` +
    `- Si sí aporta, responde SOLO la recomendación, en 1-2 frases, directa y accionable.\n` +
    `- No saludes, no te presentes, no expliques que hubo un evento.`;

  try {
    const { text, totalUsage } = await generateText({
      model: getModel(app.provider, app.model, apiKey),
      system,
      temperature: app.temperature,
      prompt: `Evento: ${type}\nDatos: ${JSON.stringify(payload ?? {}, null, 2)}`,
    });

    if (app.showUsage) {
      await logUsage(app.id, totalUsage).catch(() => null);
    }

    const message = text.trim();
    if (!message || message.toUpperCase().includes(NO_SUGGEST)) {
      await record("descartado");
      return { outcome: "descartado", detail: "El agente decidió que no amerita." };
    }

    const saved = await prisma.suggestion.create({
      data: { appId: app.id, eventType: type, message, sessionKey },
    });

    const delivered = publish(app.id, sessionKey, {
      id: saved.id,
      type: "suggestion",
      eventType: type,
      message,
      createdAt: saved.createdAt.toISOString(),
    });

    await record("sugerido");
    return { outcome: "sugerido", message, delivered };
  } catch (e) {
    await record("error");
    return { outcome: "error", detail: String(e) };
  }
}
