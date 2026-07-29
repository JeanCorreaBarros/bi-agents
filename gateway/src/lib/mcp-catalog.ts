/**
 * Catálogo de MCPs predefinidos (F7): en el panel eliges uno, pegas la key si
 * hace falta, y listo — la URL y la cabecera se rellenan solas.
 *
 * Los "integrados" viven en el propio gateway (/api/mcp/*): no piden key.
 * `url` vacía + `integradoPath` → el panel construye la URL con el origen
 * actual del gateway.
 */

export type EntradaCatalogo = {
  id: string;
  nombre: string;
  descripcion: string;
  /** Ruta dentro del gateway para los integrados (se antepone el origen). */
  integradoPath?: string;
  /** URL fija para servidores externos. */
  url?: string;
  /** Qué pide: "ninguna" | "bearer" (pega un token) | "cabecera" (Nombre: valor). */
  auth: "ninguna" | "bearer" | "cabecera";
  /** Plantilla que se precarga en el campo de autenticación del panel. */
  ejemploAuth?: string;
  /** Sugerencia de permiso requerido para el control por roles. */
  scopeSugerido?: string;
};

export const CATALOGO_MCP: EntradaCatalogo[] = [
  {
    id: "archivos",
    nombre: "Archivos y carpetas",
    descripcion:
      "Crea carpetas, guarda archivos de texto y lista lo guardado en el servidor del gateway, con link de descarga.",
    integradoPath: "/api/mcp/archivos",
    auth: "ninguna",
    scopeSugerido: "files:edit",
  },
  {
    id: "excel",
    nombre: "Excel (.xlsx)",
    descripcion:
      "Genera hojas de cálculo reales con varias hojas y encabezados, listas para descargar.",
    integradoPath: "/api/mcp/excel",
    auth: "ninguna",
    scopeSugerido: "files:edit",
  },
  {
    id: "word",
    nombre: "Word (.docx)",
    descripcion:
      "Genera documentos Word con títulos, párrafos y listas, listos para descargar.",
    integradoPath: "/api/mcp/word",
    auth: "ninguna",
    scopeSugerido: "files:edit",
  },
  {
    id: "google",
    nombre: "Google Sheets",
    descripcion:
      "Lee y escribe en hojas de cálculo de Google con una cuenta de servicio. Comparte el documento con el email de la cuenta.",
    integradoPath: "/api/mcp/google",
    auth: "cabecera",
    ejemploAuth: 'x-google-sa: {"type":"service_account","client_email":"...","private_key":"..."}',
    scopeSugerido: "sheets:edit",
  },
];
