"use client";

/**
 * Carrusel infinito de agentes en la web pública.
 *
 * Cada tarjeta muestra al agente aprendiendo un proceso en vivo (contabilidad,
 * atención al cliente, facturación…): barra de progreso, pasos que se van
 * marcando y, al terminar, el proceso pasa a "Ya sabe" y empieza otro. La idea
 * es que ningún agente tiene un puesto fijo: aprende lo que le enseñes.
 */

import { useEffect, useState } from "react";
import { ELENCO, type PersonaAgente } from "./Personas";

/** Duración de un ciclo de aprendizaje por tarjeta (ms). Debe coincidir con --ciclo en CSS. */
const CICLO = 4200;

const PROCESOS: { n: string; c: string; pasos: [string, string, string] }[] = [
  { n: "Contabilidad", c: "#22c55e", pasos: ["Lee los extractos bancarios", "Concilia los movimientos", "Registra los asientos"] },
  { n: "Atención al cliente", c: "#38bdf8", pasos: ["Recibe el caso", "Busca el historial", "Responde y cierra el ticket"] },
  { n: "Facturación", c: "#a78bfa", pasos: ["Toma el pedido", "Calcula los impuestos", "Emite la factura"] },
  { n: "Inventario", c: "#f59e0b", pasos: ["Cuenta las existencias", "Detecta faltantes", "Pide la reposición"] },
  { n: "Cobranza", c: "#f472b6", pasos: ["Revisa facturas vencidas", "Envía el recordatorio", "Registra el pago"] },
  { n: "Nómina", c: "#2dd4bf", pasos: ["Suma las horas", "Aplica deducciones", "Genera los desprendibles"] },
  { n: "Ventas", c: "#fb7185", pasos: ["Califica al prospecto", "Arma la cotización", "Hace el seguimiento"] },
  { n: "Logística", c: "#60a5fa", pasos: ["Agrupa los pedidos", "Asigna la ruta", "Confirma la entrega"] },
];

function Silueta() {
  return (
    <svg className="lp-contorno" viewBox="0 0 96 96" aria-hidden>
      <circle cx="48" cy="37" r="16" />
      <path d="M16 92c3-20 16-31 32-31s29 11 32 31" />
    </svg>
  );
}

function Check() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function TarjetaAprende({ a, inicio, retraso }: { a: PersonaAgente; inicio: number; retraso: number }) {
  const [ciclo, setCiclo] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const arranque = setTimeout(() => {
      intervalo = setInterval(() => setCiclo((c) => c + 1), CICLO);
    }, retraso);
    return () => {
      clearTimeout(arranque);
      if (intervalo) clearInterval(intervalo);
    };
  }, [retraso]);

  const total = PROCESOS.length;
  const actual = PROCESOS[(inicio + ciclo) % total];
  const sabe = [1, 2].map((k) => PROCESOS[(inicio + ciclo - k + total * 4) % total]);
  const cuenta = 3 + inicio + ciclo;

  return (
    <article
      className={`lp-car-card ${a.foto ? "" : "pronto"}`}
      style={
        {
          "--c": a.color,
          "--p": actual.c,
          // Solo el primer ciclo espera el retraso de arranque de su tarjeta.
          "--d0": ciclo === 0 ? `${retraso}ms` : "0ms",
        } as React.CSSProperties
      }
    >
      <div className="lp-car-top">
        <span className="lp-agente-foto lp-car-foto">{a.foto ? <img src={a.foto} alt={a.nombre} /> : <Silueta />}</span>
        <div className="lp-car-id">
          <h3>{a.nombre}</h3>
          {a.foto ? (
            <span className="lp-badge">
              <i aria-hidden /> Disponible
            </span>
          ) : (
            <span className="lp-badge lp-badge-pronto">Próximamente</span>
          )}
        </div>
      </div>

      {/* El key reinicia las animaciones CSS en cada proceso nuevo. */}
      <div className="lp-car-apr" key={ciclo}>
        <div className="lp-car-apr-top">
          <span className="lp-car-rec" aria-hidden />
          <small className="lp-car-estado">Aprendiendo ahora</small>
          <span className="lp-car-listo">
            <Check /> Aprendido
          </span>
        </div>
        <strong className="lp-car-proc">{actual.n}</strong>
        <div className="lp-car-barra">
          <i />
        </div>
        <ol className="lp-car-pasos">
          {actual.pasos.map((p, n) => (
            <li key={p} style={{ "--k": n } as React.CSSProperties}>
              <span className="lp-car-ck">
                <Check />
              </span>
              {p}
            </li>
          ))}
        </ol>
      </div>

      <div className="lp-car-sabe">
        <small>Ya sabe {cuenta} procesos</small>
        <div>
          {sabe.map((s) => (
            <span key={s.n} style={{ "--p": s.c } as React.CSSProperties}>
              <Check /> {s.n}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

export function AgentesCarrusel() {
  return (
    <div className="lp-car" aria-label="Agentes aprendiendo procesos">
      <div className="lp-car-pista">
        {[0, 1].map((copia) => (
          <div key={copia} className="lp-car-grupo" aria-hidden={copia === 1 || undefined}>
            {ELENCO.map((a, i) => (
              <TarjetaAprende
                key={`${copia}-${a.id}`}
                a={a}
                inicio={(i * 3 + copia * 5) % PROCESOS.length}
                retraso={(i * 700 + copia * 350) % CICLO}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
