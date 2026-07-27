/**
 * Proxy del host (EJEMPLO). Cópialo en TU app como:
 *   app/api/agent/route.ts
 *
 * El navegador del usuario habla con este endpoint (mismo origen, sin token).
 * Aquí, EN EL SERVIDOR, se inyecta el appToken y se reenvía al gateway.
 * Así el token nunca llega al cliente.
 *
 * Métodos:
 *   GET            -> metadatos de la app (nombre, ícono, color, permisos)
 *   GET ?sse=1     -> canal de sugerencias proactivas (SSE, F4)
 *   POST           -> el chat (streaming)
 *
 * Variables de entorno en la app host:
 *   AGENT_GATEWAY_URL = https://gateway.tu-dominio.com   (o http://localhost:3000)
 *   AGENT_APP_TOKEN   = app_...   (el token de ESTA app, del panel admin)
 */

import type { NextRequest } from "next/server";

export const runtime = "nodejs";

function config() {
  const gateway = process.env.AGENT_GATEWAY_URL;
  const token = process.env.AGENT_APP_TOKEN;
  if (!gateway || !token) return null;
  return { gateway, token };
}

const MISSING = "Falta AGENT_GATEWAY_URL o AGENT_APP_TOKEN";

export async function GET(req: NextRequest) {
  const cfg = config();
  if (!cfg) return new Response(MISSING, { status: 500 });

  // Reenvía la query tal cual (incluye ?sse=1&session=... para proactividad).
  const qs = req.nextUrl.search;

  const upstream = await fetch(`${cfg.gateway}/api/chat${qs}`, {
    method: "GET",
    headers: { "x-app-token": cfg.token },
  });

  // SSE: hay que devolver el stream sin buffering.
  if (req.nextUrl.searchParams.get("sse") === "1") {
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }

  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req: NextRequest) {
  const cfg = config();
  if (!cfg) return new Response(MISSING, { status: 500 });

  const body = await req.text();

  const upstream = await fetch(`${cfg.gateway}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-app-token": cfg.token,
    },
    body,
  });

  // Reenvía el stream tal cual al navegador.
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
