/** WhatsApp de ventas de Bi-Agents (Colombia, +57). Cambia aquí el número. */
export const WHATSAPP_VENTAS = "573017940950";

/** Enlace que abre un chat de WhatsApp con el mensaje ya escrito. */
export function enlaceWhatsApp(mensaje: string) {
  return `https://wa.me/${WHATSAPP_VENTAS}?text=${encodeURIComponent(mensaje)}`;
}

export const MENSAJE_DEMO = "Hola, quiero solicitar una demo de Bi-Agents para mi empresa.";

export const MENSAJE_ACCESO = "Hola, quiero solicitar acceso a la plataforma Bi-Agents o agendar una demostración.";
