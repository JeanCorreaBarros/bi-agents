import { crearServidorMcp } from "@/lib/mcp-server";
import { parseServiceAccount, accessToken } from "@/lib/google-sa";

/**
 * MCP integrado "google" (F9): Google Sheets vía cuenta de servicio.
 *
 * En el panel se registra desde el catálogo y en la cabecera de auth se pega
 * el JSON de la cuenta de servicio: `x-google-sa: {"type":"service_account"...}`.
 * Esa cabecera se guarda cifrada y llega en cada petición MCP, de donde la
 * leen las herramientas (nunca de una variable compartida: dos peticiones
 * simultáneas de agentes distintos usarían la credencial equivocada).
 *
 * Los documentos deben compartirse con el `client_email` de la cuenta.
 */
export const runtime = "nodejs";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

/** Llama a la API de Google con las credenciales de ESTA petición. */
async function google(
  headers: Headers,
  url: string,
  init?: RequestInit,
): Promise<any> {
  const raw = headers.get("x-google-sa") ?? "";
  if (!raw.trim()) {
    throw new Error(
      "Falta la cabecera x-google-sa: configúrala en el panel (Servidores MCP → cabecera de autenticación) pegando el JSON de tu cuenta de servicio.",
    );
  }
  const token = await accessToken(parseServiceAccount(raw));

  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  const texto = await res.text();
  if (!res.ok) {
    throw new Error(
      res.status === 403 || res.status === 404
        ? `Google respondió ${res.status}: ¿compartiste el documento con la cuenta de servicio?`
        : `Google respondió ${res.status}: ${texto.slice(0, 200)}`,
    );
  }
  return JSON.parse(texto);
}

const handler = crearServidorMcp("google", [
  {
    name: "info_hoja_calculo",
    description:
      "Devuelve el título y las pestañas (hojas) de un documento de Google Sheets. Úsala primero para saber qué hojas hay.",
    inputSchema: {
      type: "object",
      properties: {
        spreadsheetId: {
          type: "string",
          description: "Id del documento (el de la URL de Google Sheets)",
        },
      },
      required: ["spreadsheetId"],
    },
    run: async (args, ctx) => {
      const d = await google(
        ctx.headers,
        `${SHEETS}/${encodeURIComponent(String(args.spreadsheetId))}?fields=properties.title,sheets.properties.title`,
      );
      return {
        titulo: d?.properties?.title ?? null,
        hojas: (d?.sheets ?? []).map(
          (s: { properties?: { title?: string } }) => s?.properties?.title,
        ),
      };
    },
  },
  {
    name: "leer_hoja",
    description:
      "Lee un rango de una hoja de Google Sheets y devuelve las filas. Úsala cuando pidan datos que viven en una hoja de cálculo de Google.",
    inputSchema: {
      type: "object",
      properties: {
        spreadsheetId: { type: "string", description: "Id del documento" },
        rango: {
          type: "string",
          description: "Rango A1, ej: Hoja1!A1:D50 (o solo Hoja1)",
        },
      },
      required: ["spreadsheetId", "rango"],
    },
    run: async (args, ctx) => {
      const d = await google(
        ctx.headers,
        `${SHEETS}/${encodeURIComponent(String(args.spreadsheetId))}/values/${encodeURIComponent(String(args.rango))}`,
      );
      return { rango: d?.range ?? args.rango, filas: d?.values ?? [] };
    },
  },
  {
    name: "agregar_filas",
    description:
      "Añade filas al final de una hoja de Google Sheets. Úsala para registrar datos nuevos en una hoja existente.",
    inputSchema: {
      type: "object",
      properties: {
        spreadsheetId: { type: "string", description: "Id del documento" },
        rango: {
          type: "string",
          description: "Hoja (y rango) donde añadir, ej: Hoja1",
        },
        filas: {
          type: "array",
          description: "Filas a añadir; cada fila es un array de celdas",
          items: { type: "array", items: {} },
        },
      },
      required: ["spreadsheetId", "rango", "filas"],
    },
    run: async (args, ctx) => {
      const d = await google(
        ctx.headers,
        `${SHEETS}/${encodeURIComponent(String(args.spreadsheetId))}/values/${encodeURIComponent(String(args.rango))}:append?valueInputOption=USER_ENTERED`,
        { method: "POST", body: JSON.stringify({ values: args.filas ?? [] }) },
      );
      return {
        ok: true,
        filasAgregadas: d?.updates?.updatedRows ?? 0,
        rango: d?.updates?.updatedRange ?? null,
      };
    },
  },
]);

export { handler as POST };
