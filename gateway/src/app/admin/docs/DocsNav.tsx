"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DocPage } from "@/lib/docs";

/**
 * Índice lateral de la documentación.
 *
 * Es cliente por una sola razón: necesita `usePathname` para marcar en qué
 * página estás. Antes todos los enlaces se veían igual y no había forma de
 * saberlo salvo leyendo el título del contenido.
 */
export function DocsNav({ paginas }: { paginas: DocPage[] }) {
  const ruta = usePathname();

  return (
    <nav className="docs-nav-lista">
      {paginas.map((p) => {
        const activa = ruta === `/admin/docs/${p.slug}`;
        // Los títulos vienen como "7 · Producción": el número se saca aparte
        // para poder alinearlo en su propia columna.
        const m = p.title.match(/^(\d+)\s*·\s*(.+)$/);
        const numero = m ? m[1] : null;
        const texto = m ? m[2] : p.title;

        return (
          <Link
            key={p.slug}
            href={`/admin/docs/${p.slug}`}
            className={`docs-link ${activa ? "activo" : ""}`}
            aria-current={activa ? "page" : undefined}
          >
            <span className="docs-link-num" aria-hidden>
              {numero ?? "•"}
            </span>
            <span className="docs-link-txt">{texto}</span>
          </Link>
        );
      })}
    </nav>
  );
}
