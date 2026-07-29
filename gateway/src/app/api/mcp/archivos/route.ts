import { crearServidorMcp } from "@/lib/mcp-server";
import { appDeCabecera } from "@/lib/app-de-cabecera";
import {
  crearCarpeta,
  guardarArchivo,
  listar,
  linkDescarga,
  raizDeApp,
} from "@/lib/archivos";

/**
 * MCP integrado "archivos" (F8): carpetas y archivos de texto, con link de
 * descarga. Cada agente trabaja en SU carpeta (`App.filesDir`, configurable
 * desde el panel); si no tiene una, usa una subcarpeta propia dentro de la
 * raíz común. Dos agentes nunca se pisan los archivos.
 */
export const runtime = "nodejs";

const handler = crearServidorMcp("archivos", [
  {
    name: "crear_carpeta",
    description:
      "Crea una carpeta (y las intermedias) en el área de archivos del agente. Úsala cuando pidan organizar o crear carpetas.",
    inputSchema: {
      type: "object",
      properties: {
        ruta: { type: "string", description: "Ruta relativa, ej: reportes/2026" },
      },
      required: ["ruta"],
    },
    run: async (args, ctx) => {
      const { app, base } = await appDeCabecera(ctx.headers);
      const ruta = await crearCarpeta(app, String(args.ruta ?? ""));
      return { ok: true, carpeta: ruta, en: raizDeApp(app) };
    },
  },
  {
    name: "guardar_archivo",
    description:
      "Guarda un archivo de texto (txt, md, csv, json, html) y devuelve su link de descarga. Úsala para notas, listas o datos en texto plano.",
    inputSchema: {
      type: "object",
      properties: {
        ruta: {
          type: "string",
          description: "Ruta relativa con extensión, ej: notas/resumen.md",
        },
        contenido: { type: "string", description: "Contenido del archivo" },
      },
      required: ["ruta", "contenido"],
    },
    run: async (args, ctx) => {
      const { app, base } = await appDeCabecera(ctx.headers);
      const ruta = await guardarArchivo(
        app,
        String(args.ruta ?? ""),
        String(args.contenido ?? ""),
      );
      return { ok: true, archivo: ruta, descarga: linkDescarga(app, ruta, base) };
    },
  },
  {
    name: "listar_archivos",
    description:
      "Lista carpetas y archivos del área de archivos del agente. Úsala para ver qué hay guardado.",
    inputSchema: {
      type: "object",
      properties: {
        ruta: { type: "string", description: "Carpeta a listar; vacío = raíz" },
      },
    },
    run: async (args, ctx) => {
      const { app, base } = await appDeCabecera(ctx.headers);
      const contenido = await listar(app, String(args.ruta ?? ""));
      return { ruta: String(args.ruta ?? "") || "/", contenido };
    },
  },
]);

export { handler as POST };
