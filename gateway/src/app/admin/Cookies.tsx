"use client";

/**
 * Aviso de cookies + panel de preferencias.
 *
 * - Sale abajo la primera vez (o pasados 12 meses).
 * - "Solo necesarias" vale lo mismo que "Aceptar todas": mismo tamaño, sin trucos.
 * - Cualquier enlace puede reabrir el panel con abrirPreferenciasCookies().
 * - La elección se guarda en localStorage (bia_cookies) y se avisa con el
 *   evento "bia:cookies" para que otras partes de la app la respeten.
 */

import { useEffect, useState } from "react";
import "./cookies.css";

export type Categoria = "preferencias" | "analiticas";
type Eleccion = { v: 1; fecha: number; preferencias: boolean; analiticas: boolean };

const CLAVE = "bia_cookies";
const VIGENCIA_MS = 365 * 24 * 60 * 60 * 1000;
const EV_ABRIR = "bia:cookies-abrir";

function leer(): Eleccion | null {
  try {
    const e = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Eleccion | null;
    if (!e || e.v !== 1 || Date.now() - e.fecha > VIGENCIA_MS) return null;
    return e;
  } catch {
    return null;
  }
}

/** ¿El usuario permitió esta categoría? (Las necesarias no pasan por aquí.) */
export function permiteCookies(c: Categoria): boolean {
  if (typeof window === "undefined") return false;
  return leer()?.[c] ?? false;
}

export function abrirPreferenciasCookies() {
  window.dispatchEvent(new Event(EV_ABRIR));
}

const CATEGORIAS: { id: "necesarias" | Categoria; t: string; d: string }[] = [
  {
    id: "necesarias",
    t: "Necesarias",
    d: "Mantienen tu sesión iniciada y recuerdan esta elección. Sin ellas el panel no funciona.",
  },
  {
    id: "preferencias",
    t: "Preferencias",
    d: "Recuerdan ajustes de la interfaz, como los avisos que ya cerraste.",
  },
  {
    id: "analiticas",
    t: "Analíticas",
    d: "Hoy no usamos ninguna. Si las añadimos, solo se activarán con tu permiso.",
  },
];

export function AvisoCookies() {
  const [banner, setBanner] = useState(false);
  const [panel, setPanel] = useState(false);
  const [sel, setSel] = useState({ preferencias: false, analiticas: false });

  useEffect(() => {
    const e = leer();
    if (e) setSel({ preferencias: e.preferencias, analiticas: e.analiticas });
    else {
      // Un respiro para no tapar la primera impresión de la página.
      const t = setTimeout(() => setBanner(true), 900);
      return () => clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    const abrir = () => {
      const e = leer();
      if (e) setSel({ preferencias: e.preferencias, analiticas: e.analiticas });
      setPanel(true);
    };
    window.addEventListener(EV_ABRIR, abrir);
    return () => window.removeEventListener(EV_ABRIR, abrir);
  }, []);

  useEffect(() => {
    if (!panel) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPanel(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [panel]);

  function guardar(preferencias: boolean, analiticas: boolean) {
    const e: Eleccion = { v: 1, fecha: Date.now(), preferencias, analiticas };
    localStorage.setItem(CLAVE, JSON.stringify(e));
    if (!preferencias) localStorage.removeItem("avisosOcultos");
    setSel({ preferencias, analiticas });
    setBanner(false);
    setPanel(false);
    window.dispatchEvent(new CustomEvent("bia:cookies", { detail: e }));
  }

  return (
    <>
      {banner && !panel && (
        <div className="ck-banner" role="region" aria-label="Aviso de cookies">
          <span className="ck-ic" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" />
              <path d="M8.5 8.5v.01M16 15.5v.01M12 12v.01M11 17v.01M7 14v.01" />
            </svg>
          </span>
          <div className="ck-txt">
            <strong>Usamos cookies, solo las justas</strong>
            <p>
              Las necesarias mantienen tu sesión. Las de preferencias son opcionales y no usamos publicidad.{" "}
              <a href="/admin/legal/cookies">Política de cookies</a>
            </p>
          </div>
          <div className="ck-acciones">
            <button type="button" className="ck-btn ck-link" onClick={() => setPanel(true)}>
              Configurar
            </button>
            <button type="button" className="ck-btn" onClick={() => guardar(false, false)}>
              Solo necesarias
            </button>
            <button type="button" className="ck-btn ck-pri" onClick={() => guardar(true, true)}>
              Aceptar todas
            </button>
          </div>
        </div>
      )}

      {panel && (
        <div className="ck-modal" role="dialog" aria-modal="true" aria-labelledby="ck-titulo" onClick={() => setPanel(false)}>
          <div className="ck-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ck-x" aria-label="Cerrar" onClick={() => setPanel(false)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <h2 id="ck-titulo">Preferencias de cookies</h2>
            <p className="ck-sub">
              Elige qué podemos guardar en tu navegador. Puedes cambiarlo cuando quieras desde el pie de página.
            </p>

            <ul className="ck-lista">
              {CATEGORIAS.map((c) => {
                const fija = c.id === "necesarias";
                const on = fija ? true : sel[c.id as Categoria];
                return (
                  <li key={c.id}>
                    <div>
                      <strong>
                        {c.t}
                        {fija && <span className="ck-tag">Siempre activas</span>}
                      </strong>
                      <p>{c.d}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={c.t}
                      disabled={fija}
                      className={`ck-switch ${on ? "on" : ""}`}
                      onClick={() => !fija && setSel((s) => ({ ...s, [c.id]: !s[c.id as Categoria] }))}
                    >
                      <i />
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="ck-pie">
              <a href="/admin/legal/cookies">Ver la política completa</a>
              <div className="ck-acciones">
                <button type="button" className="ck-btn" onClick={() => guardar(false, false)}>
                  Solo necesarias
                </button>
                <button type="button" className="ck-btn ck-pri" onClick={() => guardar(sel.preferencias, sel.analiticas)}>
                  Guardar elección
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
