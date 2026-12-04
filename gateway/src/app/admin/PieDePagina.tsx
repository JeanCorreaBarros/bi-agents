"use client";

/**
 * Pie de página de la web pública (landing y páginas legales).
 * Los enlaces de producto apuntan a /admin#… para que funcionen desde cualquier página.
 */

import { AgentOrb } from "../../../widget/AgentChat";
import { abrirPreferenciasCookies } from "./Cookies";
import { DOCS_LEGALES, EMPRESA } from "./legal/contenido";
import "./pie.css";

type Props = {
  /** En la landing abre el acceso en ventana; si falta, enlaza a /admin. */
  onEntrar?: () => void;
  inert?: boolean;
};

const PRODUCTO = [
  { href: "/admin#plataforma", t: "Plataforma" },
  { href: "/admin#agentes", t: "Agentes" },
  { href: "/admin#aprendizaje", t: "Aprendizaje" },
  { href: "/admin#escritorio", t: "Escritorio" },
  { href: "/admin#planes", t: "Planes" },
];

const RECURSOS = [
  { href: "/admin/docs/README", t: "Documentación" },
  { href: "/admin#como-funciona", t: "Cómo funciona" },
  { href: "/admin#seguridad", t: "Seguridad" },
];

const SELLOS = [
  { t: "Claves cifradas", d: "M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" },
  { t: "Tú apruebas cada acción", d: "M20 6 9 17l-5-5" },
  { t: "Registro de auditoría", d: "M9 11h6M9 15h6M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" },
];

function Flecha() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

export function PieDePagina({ onEntrar, inert }: Props) {
  const anio = new Date().getFullYear();

  return (
    <footer className="pie" inert={inert || undefined}>
      <div className="pie-luz" aria-hidden />
      <div className="pie-in">
        <div className="pie-grid">
          <div className="pie-marca">
            <a href="/admin#inicio" className="pie-logo">
              <AgentOrb size={28} accent="#8b5cf6" mood="idle" />
              <span>
                Bi-<strong>Agents</strong>
              </span>
            </a>
            <p>Agentes de IA con rostro propio que aprenden tus procesos paso a paso y trabajan junto a tu equipo.</p>
            <ul className="pie-sellos">
              {SELLOS.map((s) => (
                <li key={s.t}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={s.d} />
                  </svg>
                  {s.t}
                </li>
              ))}
            </ul>
            {onEntrar ? (
              <button type="button" className="pie-cta" onClick={onEntrar}>
                Entrar al panel <Flecha />
              </button>
            ) : (
              <a href="/admin" className="pie-cta">
                Entrar al panel <Flecha />
              </a>
            )}
          </div>

          <nav className="pie-col" aria-label="Producto">
            <h4>Producto</h4>
            <ul>
              {PRODUCTO.map((l) => (
                <li key={l.href}>
                  <a href={l.href}>{l.t}</a>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="pie-col" aria-label="Recursos">
            <h4>Recursos</h4>
            <ul>
              {RECURSOS.map((l) => (
                <li key={l.href}>
                  <a href={l.href}>{l.t}</a>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="pie-col" aria-label="Legal">
            <h4>Legal</h4>
            <ul>
              {DOCS_LEGALES.map((d) => (
                <li key={d.slug}>
                  <a href={`/admin/legal/${d.slug}`}>{d.titulo}</a>
                </li>
              ))}
              <li>
                <button type="button" onClick={abrirPreferenciasCookies}>
                  Preferencias de cookies
                </button>
              </li>
            </ul>
          </nav>
        </div>

        <div className="pie-abajo">
          <small>
            © {anio} {EMPRESA.marca}. Todos los derechos reservados.
          </small>
          <div className="pie-abajo-links">
            <a href="/admin/legal/privacidad">Privacidad</a>
            <a href="/admin/legal/terminos">Términos</a>
            <a href="/admin/legal/cookies">Cookies</a>
            <a href="#inicio" className="pie-arriba" aria-label="Volver arriba" onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </a>
          </div>
        </div>
      </div>

      <div className="pie-marca-agua" aria-hidden>
        Bi-Agents
      </div>
    </footer>
  );
}
