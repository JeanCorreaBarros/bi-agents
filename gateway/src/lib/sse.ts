/**
 * Canal SSE (Server-Sent Events) para empujar sugerencias al chat abierto (F4).
 *
 * Se eligió SSE en vez de WebSocket porque el flujo es en un solo sentido
 * (servidor → navegador), va sobre HTTP normal y reconecta solo.
 */

import { subscribe, type Suggestion } from "./bus";

export function sseResponse(
  appId: string,
  sessionKey: string | null,
): Response {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const write = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
          return true;
        } catch {
          return false; // cliente ya cerró
        }
      };

      write(`data: ${JSON.stringify({ type: "ready" })}\n\n`);

      unsubscribe = subscribe({
        appId,
        sessionKey,
        send: (s: Suggestion) => {
          write(`data: ${JSON.stringify(s)}\n\n`);
        },
      });

      // Comentario periódico para que proxies no corten la conexión inactiva.
      heartbeat = setInterval(() => {
        if (!write(`: ping\n\n`)) {
          if (heartbeat) clearInterval(heartbeat);
          unsubscribe?.();
        }
      }, 25000);
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // evita buffering en nginx
    },
  });
}
