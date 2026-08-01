/**
 * Lectura de la documentación (carpeta `docs/`) para mostrarla en el panel.
 *
 * Los archivos son Markdown escritos por nosotros (contenido de confianza),
 * así que se renderizan a HTML directamente. Solo se sirven archivos de esa
 * carpeta y con nombre de la lista blanca, para que nadie pueda pedir rutas
 * arbitrarias del disco.
 */

import fs from "fs/promises";
import path from "path";
import { marked } from "marked";

export type DocPage = {
  /** Identificador en la URL, ej: "02-panel-admin" */
  slug: string;
  /** Título que se muestra en el menú */
  title: string;
};

/** Orden e índice del menú de documentación. */
export const DOC_PAGES: DocPage[] = [
  { slug: "README", title: "Introducción" },
  { slug: "01-instalacion", title: "1 · Instalación" },
  { slug: "02-panel-admin", title: "2 · Panel de administración" },
  { slug: "03-integrar-widget", title: "3 · Integrar el widget" },
  { slug: "04-herramientas", title: "4 · Herramientas" },
  { slug: "05-proactividad", title: "5 · Proactividad" },
  { slug: "06-api-referencia", title: "6 · Referencia de API" },
  { slug: "07-produccion", title: "7 · Producción" },
  { slug: "08-mcp", title: "8 · Servidores MCP" },
  { slug: "09-endurecimiento", title: "9 · Moderación y logs" },
  { slug: "10-historial", title: "10 · Historial de conversaciones" },
  { slug: "11-easypanel", title: "11 · Desplegar en Easypanel" },
  { slug: "12-roles-y-permisos", title: "12 · Roles, permisos y auditoría" },
  { slug: "13-mcps-integrados", title: "13 · Archivos, Excel, Word y Google" },
  { slug: "14-generar-openapi", title: "14 · Generar el OpenAPI de tu app" },
];

const DOCS_DIR = path.join(process.cwd(), "docs");

export function isValidDocSlug(slug: string): boolean {
  return DOC_PAGES.some((p) => p.slug === slug);
}

/** Devuelve el documento renderizado a HTML, o null si no existe. */
export async function renderDoc(slug: string): Promise<string | null> {
  if (!isValidDocSlug(slug)) return null;

  let raw: string;
  try {
    raw = await fs.readFile(path.join(DOCS_DIR, `${slug}.md`), "utf8");
  } catch {
    return null;
  }

  // Los enlaces entre documentos son relativos (ej: "04-herramientas.md").
  // Se reescriben para que funcionen dentro del panel.
  const withPanelLinks = raw.replace(
    /\]\((README|\d{2}-[a-z-]+)\.md\)/g,
    (_m, target) => `](/admin/docs/${target})`,
  );

  return marked.parse(withPanelLinks, { async: false }) as string;
}
