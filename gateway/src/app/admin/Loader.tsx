"use client";

/**
 * Pantalla de carga mientras se verifica la sesión.
 *
 * Sutil y con la misma estética de la web pública: fondo azul noche, la marca
 * Bi-Agents y los rostros del equipo; un aro de luz pasa de un agente a
 * otro mientras el texto de estado cambia. Mismo fondo que la portada para
 * que al terminar no haya un salto de color.
 */

import { useEffect, useState, type CSSProperties } from "react";
import { AgentOrb } from "../../../widget/AgentChat";
import { ELENCO } from "./Personas";
import "./loader.css";

const EQUIPO = ELENCO.filter((p) => p.foto);

const MENSAJES = ["Verificando sesión…", "Preparando a tu equipo…", "Conectando a los agentes…"];

export function AdminLoader() {
  const [m, setM] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setM((x) => (x + 1) % MENSAJES.length), 1600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="ld" role="status" aria-live="polite">
      <div className="ld-luz" aria-hidden />

      <div className="ld-caja">
        <div className="ld-marca">
          <AgentOrb size={26} accent="#8b5cf6" mood="thinking" />
          <span>
            Bi-<strong>Agents</strong>
          </span>
        </div>

        <div className="ld-equipo" aria-hidden style={{ "--total": EQUIPO.length } as CSSProperties}>
          {EQUIPO.map((p, n) => (
            <span key={p.id} className="ld-av" style={{ "--c": p.color, "--n": n } as CSSProperties}>
              <img src={p.foto} alt="" />
            </span>
          ))}
        </div>

        <p className="ld-texto" key={m}>
          {MENSAJES[m]}
        </p>
        <div className="ld-barra" aria-hidden>
          <span />
        </div>
      </div>
    </div>
  );
}
