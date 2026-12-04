import { notFound } from "next/navigation";
import { DOCS_LEGALES, EMPRESA, docLegal } from "../contenido";
import { BotonPreferencias } from "../BotonPreferencias";

export function generateStaticParams() {
  return DOCS_LEGALES.map((d) => ({ doc: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const d = docLegal((await params).doc);
  return { title: d ? `${d.titulo} — Bi-Agents` : "Legal — Bi-Agents" };
}

function idDe(h: string) {
  return h
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export default async function PaginaLegal({ params }: { params: Promise<{ doc: string }> }) {
  const d = docLegal((await params).doc);
  if (!d) notFound();

  return (
    <main className="lg-main">
      <div className="lg-hero">
        <span className="lg-kicker">Legal</span>
        <h1>{d.titulo}</h1>
        <p>{d.resumen}</p>
        <small>Última actualización: {EMPRESA.actualizado}</small>
      </div>

      <div className="lg-grid">
        <aside className="lg-lado">
          <nav aria-label="Documentos legales">
            <h4>Documentos</h4>
            <ul>
              {DOCS_LEGALES.map((x) => (
                <li key={x.slug}>
                  <a href={`/admin/legal/${x.slug}`} aria-current={x.slug === d.slug ? "page" : undefined}>
                    {x.titulo}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="En esta página" className="lg-indice">
            <h4>En esta página</h4>
            <ol>
              {d.bloques.map((b) => (
                <li key={b.h}>
                  <a href={`#${idDe(b.h)}`}>{b.h}</a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <article className="lg-art">
          {d.bloques.map((b, n) => (
            <section key={b.h} id={idDe(b.h)}>
              <h2>
                <span>{String(n + 1).padStart(2, "0")}</span>
                {b.h}
              </h2>
              {b.p?.map((t) => <p key={t}>{t}</p>)}
              {b.lista && (
                <ul>
                  {b.lista.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
              {b.nota && <p>{b.nota}</p>}
            </section>
          ))}

          {d.slug === "cookies" && (
            <div className="lg-caja">
              <div>
                <strong>Cambia tu elección cuando quieras</strong>
                <p>Abre el panel y activa o desactiva cada categoría.</p>
              </div>
              <BotonPreferencias />
            </div>
          )}

          <div className="lg-contacto">
            ¿Dudas sobre este documento? Escríbenos a <strong>{EMPRESA.correo}</strong>.
          </div>
        </article>
      </div>
    </main>
  );
}
