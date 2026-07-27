"use client";

import { AgentOrb } from "../../../widget/AgentChat";

/**
 * Pantalla de carga del panel.
 *
 * Muestra el orbe "pensando" sobre un esqueleto de la interfaz real, para que
 * la espera se sienta como que algo se está montando y no como una pantalla
 * en blanco.
 */
export function AdminLoader() {
  return (
    <div className="loader-shell">
      {/* Esqueleto de la barra lateral */}
      <aside className="loader-side">
        <div className="sk sk-brand" />
        <div className="sk sk-label" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="sk sk-item" style={{ animationDelay: `${i * 0.12}s` }} />
        ))}
      </aside>

      {/* Contenido */}
      <div className="loader-main">
        <div className="loader-hero">
          <AgentOrb size={104} accent="#363a52" mood="thinking" />
          <div className="loader-text">Preparando tus agentes…</div>
          <div className="loader-bar">
            <span />
          </div>
        </div>

        <div className="loader-cards">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="sk sk-card"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
