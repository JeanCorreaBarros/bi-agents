"use client";

import type { CSSProperties } from "react";
import { AgentOrb } from "../../../widget/AgentChat";

/** Chispas que suben por el haz de luz. Cada una con su desvío y su retardo. */
const CHISPAS = [
  { x: -46, delay: "0s", dur: "2.9s", size: 4 },
  { x: -22, delay: "0.7s", dur: "3.4s", size: 3 },
  { x: -6, delay: "1.6s", dur: "2.6s", size: 5 },
  { x: 16, delay: "0.35s", dur: "3.1s", size: 3 },
  { x: 38, delay: "2.1s", dur: "3.6s", size: 4 },
  { x: 52, delay: "1.2s", dur: "2.8s", size: 3 },
];

/**
 * Pantalla de carga de verificación de sesión.
 *
 * Un agente materializándose sobre su base: la base late, el haz de luz lo
 * proyecta y las chispas suben mientras se comprueba la sesión.
 *
 * Comparte fondo con el login (mismas capas de rejilla y estrellas) para que
 * al terminar la comprobación no haya un salto de color.
 */
export function AdminLoader() {
  return (
    <div className="loader-auth-screen" role="status" aria-live="polite">
      <div className="login-bg-grid" aria-hidden />
      <div className="login-bg-stars" aria-hidden />
      <div className="loader-auth-glow" aria-hidden />

      <div className="loader-auth-content">
        <div className="loader-escena" aria-hidden>
          {/* Haz de luz: se abre hacia arriba desde la base. */}
          <div className="loader-haz" />

          {CHISPAS.map((c, i) => (
            <span
              key={i}
              className="loader-chispa"
              style={
                {
                  "--x": `${c.x}px`,
                  "--tam": `${c.size}px`,
                  animationDelay: c.delay,
                  animationDuration: c.dur,
                } as CSSProperties
              }
            />
          ))}

          {/* El agente, flotando sobre la base. */}
          <div className="loader-orbe">
            <AgentOrb size={104} accent="#8b5cf6" mood="thinking" />
          </div>

          {/* Base holográfica: disco oscuro, luz interior y aro que se expande. */}
          <div className="loader-base">
            <div className="loader-base-luz" />
          </div>
          <div className="loader-base-aro" />
        </div>

        <p className="loader-auth-text">Verificando sesión…</p>
        <div className="loader-barra">
          <span />
        </div>
      </div>
    </div>
  );
}
