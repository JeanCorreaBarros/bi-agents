/**
 * Avisos del gateway (Configuración → Notificaciones y webhooks).
 *
 * Antes esta pantalla solo guardaba una URL que nadie llamaba nunca. Ahora
 * hay un único sitio que envía: `notificar()`.
 *
 * No hay correo, y no es un olvido: el proyecto no tiene ninguna forma de
 * enviarlo (ni SMTP, ni Resend, ni nada). Los avisos salen por el webhook si
 * está configurado, y siempre se pueden ver en la barra del panel, que los
 * calcula por su cuenta en `/api/admin/health`.
 */

import { prisma } from "./db";

/**
 * El aviso de gasto alto NO está aquí a propósito: se pidió que saliera solo
 * en el panel, y lo calcula `/api/admin/health` en cada visita. Mandarlo
 * además por webhook obligaría a recordar a quién ya se le avisó, para no
 * repetir el mismo mensaje cada vez que alguien abre el panel.
 */
export type Evento = "agente_creado" | "agente_borrado" | "prueba";

export type Aviso = {
  evento: Evento;
  /** Frase lista para leer, para no obligar a interpretar el JSON. */
  mensaje: string;
  /** Datos del suceso (id y nombre del agente, importes…). */
  datos?: Record<string, unknown>;
};

/** Cuánto se espera al webhook antes de rendirse. */
const TIMEOUT_MS = 5000;

async function urlDelWebhook(empresaId: string): Promise<string | null> {
  const s = await prisma.adminSettings
    .findUnique({
      where: { id: empresaId },
      select: { webhookUrl: true },
    })
    .catch(() => null);
  return s?.webhookUrl?.trim() || null;
}

/**
 * Envía un aviso al webhook configurado.
 *
 * Devuelve qué pasó, para que el botón «Probar» de la pantalla pueda decir
 * si llegó o no. En el uso normal nadie mira el resultado: un webhook caído
 * no puede impedir que se cree un agente.
 */
export async function enviarAlWebhook(
  empresaId: string,
  aviso: Aviso,
): Promise<{ ok: boolean; detalle: string }> {
  const url = await urlDelWebhook(empresaId);
  if (!url) return { ok: false, detalle: "No hay webhook configurado" };

  const cuerpo = JSON.stringify({
    ...aviso,
    fecha: new Date().toISOString(),
    origen: "bi-voo-agents",
  });

  try {
    // Sin timeout, un servidor que acepta la conexión y no contesta deja la
    // petición colgada hasta que el runtime se cansa.
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: cuerpo,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok
      ? { ok: true, detalle: `Respondió ${res.status}` }
      : { ok: false, detalle: `Respondió ${res.status}` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error desconocido";
    return { ok: false, detalle: `No se pudo conectar: ${msg}` };
  }
}

/**
 * Avisa sin hacer esperar a nadie ni romper nada si el webhook falla.
 * Es la que se usa desde las rutas.
 */
export function notificar(empresaId: string, aviso: Aviso): void {
  enviarAlWebhook(empresaId, aviso).catch(() => {
    /* fuego y olvido: el aviso es un extra, no parte de la operación */
  });
}
