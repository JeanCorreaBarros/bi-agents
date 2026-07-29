import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { rutaSegura, raizDeApp, firmaValida } from "@/lib/archivos";

/**
 * Descarga de los archivos generados por los MCPs integrados (F8).
 *
 * Formato: /api/archivos/<slug-del-agente>/<ruta...>?f=<firma>
 *
 * Dos comprobaciones, las dos necesarias:
 *   - la ruta se resuelve DENTRO de la carpeta de ese agente (corta los `..`),
 *   - la firma tiene que cuadrar: el link es la llave del archivo, y sin ella
 *     bastaría con adivinar un nombre para bajarse el archivo de otro.
 */
export const runtime = "nodejs";

const TIPOS: Record<string, string> = {
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".html": "text/html; charset=utf-8",
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ ruta: string[] }> },
) {
  const { ruta } = await params;
  const [slug, ...resto] = ruta ?? [];
  const relativa = resto.join("/");
  if (!slug || !relativa) return new Response("Ruta incompleta", { status: 400 });

  const firma = new URL(req.url).searchParams.get("f") ?? "";
  if (!firmaValida(slug, relativa, firma)) {
    return new Response("Enlace inválido o caducado", { status: 403 });
  }

  const app = await prisma.app.findUnique({
    where: { slug },
    select: { slug: true, filesDir: true },
  });
  if (!app) return new Response("Agente no encontrado", { status: 404 });

  let destino: string;
  try {
    destino = rutaSegura(raizDeApp(app), relativa);
  } catch {
    return new Response("Ruta no permitida", { status: 400 });
  }

  try {
    const contenido = await fs.readFile(destino);
    const ext = path.extname(destino).toLowerCase();
    const nombre = path.basename(destino);
    return new Response(new Uint8Array(contenido), {
      headers: {
        "Content-Type": TIPOS[ext] ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(nombre)}"`,
      },
    });
  } catch {
    return new Response("Archivo no encontrado", { status: 404 });
  }
}
