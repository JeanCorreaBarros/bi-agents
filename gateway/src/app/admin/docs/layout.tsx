import Link from "next/link";
import { DOC_PAGES } from "@/lib/docs";
import { DocsNav } from "./DocsNav";
import "../admin.css";
import "./docs.css";
import "../theme-bivoo.css";

export const metadata = {
  title: "Documentación — Bi-Agents",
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
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Volver al panel
        </Link>

        <div className="docs-nav-head">
          <h2 className="docs-nav-title">Documentación</h2>
          <span className="docs-nav-count">{DOC_PAGES.length}</span>
        </div>

        <DocsNav paginas={DOC_PAGES} />
      </aside>

      <main className="docs-main">{children}</main>
    </div>
  );
}
