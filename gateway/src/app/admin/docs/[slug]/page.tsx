import Link from "next/link";
import { isAuthedServer } from "@/lib/admin-auth";
import { renderDoc, DOC_PAGES } from "@/lib/docs";

export const runtime = "nodejs";

/** Prerenderiza las rutas conocidas. */
export function generateStaticParams() {
  return DOC_PAGES.map((p) => ({ slug: p.slug }));
}

export default async function DocPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (!(await isAuthedServer())) {
    return (
      <div className="docs-locked">
        <p>Necesitas iniciar sesión para ver la documentación.</p>
        <Link href="/admin" className="docs-link-btn">
          Ir al panel
        </Link>
      </div>
    );
  }

  const { slug } = await params;
  const html = await renderDoc(slug);

  if (!html) {
    return (
      <div className="docs-locked">
        <p>No se encontró ese documento.</p>
        <Link href="/admin/docs/README" className="docs-link-btn">
          Ver el índice
        </Link>
      </div>
    );
  }

  // El HTML viene de nuestros propios archivos Markdown (contenido de
  // confianza del repositorio), no de entrada de usuarios.
  return (
    <article className="docs-content" dangerouslySetInnerHTML={{ __html: html }} />
  );
}
