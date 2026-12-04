/**
 * GET /v1/models — compatible con OpenAI.
 *
 * Muchos clientes piden esta lista al arrancar para llenar su selector de
 * modelos. Si no existe, algunos ni siquiera intentan conectarse.
 *
 * Se devuelve UN solo "modelo": el agente al que da acceso la clave. No se
 * exponen los demás agentes ni el modelo real que hay debajo — quien consume
 * la API no tiene por qué saber si por dentro es GPT-5 Nano o Claude, y así
 * puedes cambiarlo sin avisarle.
 */

import { appPorClaveApi, claveDePeticion } from "@/lib/api-keys";
import { esRostro, fotoDeAgente, urlPublica } from "@/lib/rostros";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const app = await appPorClaveApi(claveDePeticion(req));
  if (!app) {
    return Response.json(
      {
        error: {
          message: "Clave de API inválida, revocada o de un agente desactivado.",
          type: "invalid_request_error",
        },
      },
      { status: 401 },
    );
  }

  return Response.json({
    object: "list",
    data: [
      {
        id: app.slug,
        object: "model",
        created: Math.floor(app.createdAt.getTime() / 1000),
        owned_by: "agent-gateway",
        // Extra para la app de escritorio de Bi-Agents (los clientes OpenAI lo ignoran).
        bi_agent: {
          id: app.id,
          name: app.name,
          rol: app.rol?.trim() || null,
          persona: esRostro(app.persona) ? app.persona : null,
          accentColor: app.accentColor,
          photoUrl: fotoDeAgente(app.persona, urlPublica(req)),
        },
      },
    ],
  });
}
