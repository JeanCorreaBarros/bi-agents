import Link from "next/link";
import { DOC_PAGES } from "@/lib/docs";
import "../admin.css";
import "./docs.css";

export const metadata = {
  title: "Documentación — Agente IA",
};

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="docs-wrap">
      <aside className="docs-nav">
        <Link href="/admin" className="docs-back">
          ← Volver al panel
        </Link>
        <h2 className="docs-nav-title">Documentación</h2>
        <nav>
          {DOC_PAGES.map((p) => (
            <Link key={p.slug} href={`/admin/docs/${p.slug}`} className="docs-link">
              {p.title}
            </Link>
          ))}
        </nav>
      </aside>

      <main className="docs-main">{children}</main>
    </div>
  );
}
