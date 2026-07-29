import {
  Document,
  Packer,
  Paragraph,
  HeadingLevel,
  TextRun,
} from "docx";
import { crearServidorMcp } from "@/lib/mcp-server";
import { appDeCabecera } from "@/lib/app-de-cabecera";
import { guardarArchivo, linkDescarga } from "@/lib/archivos";

/**
 * MCP integrado "word" (F8): genera documentos .docx reales (lib docx) en la
 * carpeta DE ESTE agente y devuelve el link de descarga.
 */
export const runtime = "nodejs";

type Bloque = {
  tipo?: string; // "titulo" | "subtitulo" | "parrafo" | "lista"
  texto?: string;
  items?: string[];
};

const handler = crearServidorMcp("word", [
  {
    name: "generar_word",
    description:
      "Crea un documento Word (.docx) a partir de bloques (título, subtítulo, párrafo, lista) y devuelve su link de descarga. Úsala cuando pidan un documento, carta, acta o informe en Word.",
    inputSchema: {
      type: "object",
      properties: {
        nombre: {
          type: "string",
          description: "Nombre del archivo sin extensión, ej: acta-reunion",
        },
        carpeta: {
          type: "string",
          description: "Carpeta destino (opcional), ej: documentos",
        },
        bloques: {
          type: "array",
          description: "Contenido del documento, en orden",
          items: {
            type: "object",
            properties: {
              tipo: {
                type: "string",
                enum: ["titulo", "subtitulo", "parrafo", "lista"],
              },
              texto: { type: "string", description: "Texto del bloque" },
              items: {
                type: "array",
                items: { type: "string" },
                description: "Solo para tipo lista",
              },
            },
            required: ["tipo"],
          },
        },
      },
      required: ["nombre", "bloques"],
    },
    run: async (args, ctx) => {
      const { app, base } = await appDeCabecera(ctx.headers);
      const nombre = String(args.nombre ?? "documento").replace(/[^\w\-. ]/g, "_");
      const carpeta = String(args.carpeta ?? "").trim();
      const bloques = (args.bloques ?? []) as Bloque[];
      if (!Array.isArray(bloques) || bloques.length === 0) {
        throw new Error("Falta 'bloques' con el contenido del documento");
      }

      const parrafos: Paragraph[] = [];
      for (const b of bloques) {
        const texto = String(b.texto ?? "");
        if (b.tipo === "titulo") {
          parrafos.push(
            new Paragraph({ text: texto, heading: HeadingLevel.HEADING_1 }),
          );
        } else if (b.tipo === "subtitulo") {
          parrafos.push(
            new Paragraph({ text: texto, heading: HeadingLevel.HEADING_2 }),
          );
        } else if (b.tipo === "lista") {
          for (const item of b.items ?? []) {
            parrafos.push(
              new Paragraph({ text: String(item), bullet: { level: 0 } }),
            );
          }
        } else {
          parrafos.push(
            new Paragraph({ children: [new TextRun(texto)] }),
          );
        }
      }

      const doc = new Document({ sections: [{ children: parrafos }] });
      const buffer = await Packer.toBuffer(doc);
      const ruta = await guardarArchivo(
        app,
        `${carpeta ? carpeta + "/" : ""}${nombre}.docx`,
        Buffer.from(buffer),
      );
      return { ok: true, archivo: ruta, descarga: linkDescarga(app, ruta, base) };
    },
  },
]);

export { handler as POST };
