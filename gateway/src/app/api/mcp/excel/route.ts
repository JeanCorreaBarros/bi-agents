import ExcelJS from "exceljs";
import { crearServidorMcp } from "@/lib/mcp-server";
import { appDeCabecera } from "@/lib/app-de-cabecera";
import { guardarArchivo, linkDescarga } from "@/lib/archivos";

/**
 * MCP integrado "excel" (F8): genera archivos .xlsx reales (ExcelJS) en la
 * carpeta DE ESTE agente y devuelve el link de descarga.
 */
export const runtime = "nodejs";

const handler = crearServidorMcp("excel", [
  {
    name: "generar_excel",
    description:
      "Crea un archivo Excel (.xlsx) con una o varias hojas y devuelve su link de descarga. La primera fila de cada hoja se usa como encabezados. Úsala cuando pidan un Excel, una hoja de cálculo o exportar datos en tabla.",
    inputSchema: {
      type: "object",
      properties: {
        nombre: {
          type: "string",
          description: "Nombre del archivo sin extensión, ej: ventas-julio",
        },
        carpeta: {
          type: "string",
          description: "Carpeta destino (opcional), ej: reportes",
        },
        hojas: {
          type: "array",
          description: "Hojas del libro",
          items: {
            type: "object",
            properties: {
              nombre: { type: "string", description: "Nombre de la hoja" },
              filas: {
                type: "array",
                description:
                  "Filas; cada fila es un array de celdas (texto o número). La primera fila son los encabezados.",
                items: { type: "array", items: {} },
              },
            },
            required: ["nombre", "filas"],
          },
        },
      },
      required: ["nombre", "hojas"],
    },
    run: async (args, ctx) => {
      const { app, base } = await appDeCabecera(ctx.headers);
      const nombre = String(args.nombre ?? "archivo").replace(/[^\w\-. ]/g, "_");
      const carpeta = String(args.carpeta ?? "").trim();
      const hojas = (args.hojas ?? []) as {
        nombre?: string;
        filas?: unknown[][];
      }[];
      if (!Array.isArray(hojas) || hojas.length === 0) {
        throw new Error("Falta 'hojas' con al menos una hoja");
      }

      const libro = new ExcelJS.Workbook();
      for (const h of hojas) {
        const hoja = libro.addWorksheet(String(h.nombre ?? "Hoja"));
        for (const fila of h.filas ?? []) {
          hoja.addRow(Array.isArray(fila) ? fila : [fila]);
        }
        // Encabezados en negrita: la primera fila describe las columnas.
        hoja.getRow(1).font = { bold: true };
      }

      const buffer = Buffer.from(await libro.xlsx.writeBuffer());
      const ruta = await guardarArchivo(
        app,
        `${carpeta ? carpeta + "/" : ""}${nombre}.xlsx`,
        buffer,
      );
      return { ok: true, archivo: ruta, descarga: linkDescarga(app, ruta, base) };
    },
  },
]);

export { handler as POST };
