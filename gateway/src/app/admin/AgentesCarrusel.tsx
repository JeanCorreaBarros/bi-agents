"use client";

/**
 * Carrusel infinito de agentes en la web pública.
 *
 * Cada tarjeta muestra al agente aprendiendo un proceso en vivo (contabilidad,
 * atención al cliente, facturación…): barra de progreso, pasos que se van
 * marcando y, al terminar, el proceso pasa a "Ya sabe" y empieza otro. La idea
 * es que ningún agente tiene un puesto fijo: aprende lo que le enseñes.
 */

import { useEffect, useRef, useState } from "react";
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

/** Segundos que tarda el carrusel en dar una vuelta completa solo. */
const VUELTA_S = 60;
const VUELTA_MOVIL_S = 45;
/** Tras tocar flechas o arrastrar, espera esto antes de volver a avanzar solo. */
const PAUSA_TRAS_USO_MS = 3000;

function Flecha({ dir }: { dir: "izq" | "der" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "izq" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

export function AgentesCarrusel() {
  const pista = useRef<HTMLDivElement>(null);
  const grupo = useRef<HTMLDivElement>(null);
  // Estado del movimiento fuera de React: se actualiza en cada fotograma.
  const mov = useRef({
    x: 0, // desplazamiento actual (px), siempre dentro de [0, ancho de una copia)
    pendiente: 0, // recorrido que falta por animar tras pulsar una flecha
    encima: false,
    arrastre: null as null | { id: number; inicioX: number; inicioDesp: number; movido: boolean },
    quietoHasta: 0,
  });
  const [arrastrando, setArrastrando] = useState(false);

  useEffect(() => {
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let antes = performance.now();
    const paso = (ahora: number) => {
      const dt = Math.min(0.05, (ahora - antes) / 1000);
      antes = ahora;
      const m = mov.current;
      const ancho = grupo.current?.offsetWidth ?? 0;
      if (ancho > 0) {
        if (!m.arrastre) {
          if (m.pendiente !== 0) {
            // Desliza suave hasta la tarjeta siguiente o anterior.
            const avance = m.pendiente * (1 - Math.exp(-dt * 9));
            m.x += Math.abs(m.pendiente - avance) < 0.5 ? m.pendiente : avance;
            m.pendiente = Math.abs(m.pendiente - avance) < 0.5 ? 0 : m.pendiente - avance;
          } else if (!reducido && !m.encima && ahora >= m.quietoHasta) {
            const vuelta = window.innerWidth <= 640 ? VUELTA_MOVIL_S : VUELTA_S;
            m.x += (ancho / vuelta) * dt;
          }
        }
        // Dos copias idénticas: al pasar de una copia completa se vuelve al inicio sin que se note.
        m.x = ((m.x % ancho) + ancho) % ancho;
        if (pista.current) pista.current.style.transform = `translate3d(${-m.x}px,0,0)`;
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, []);

  /** Ancho de una tarjeta más su separación. */
  const anchoTarjeta = () => {
    const t = grupo.current?.firstElementChild as HTMLElement | null;
    if (!t) return 320;
    return t.offsetWidth + parseFloat(getComputedStyle(t).marginRight || "0");
  };

  const mover = (sentido: 1 | -1) => {
    const m = mov.current;
    const t = anchoTarjeta();
    // Ajusta a la tarjeta entera más cercana en ese sentido.
    const destino = sentido > 0 ? Math.floor((m.x + m.pendiente) / t + 0.02) * t + t : Math.ceil((m.x + m.pendiente) / t - 0.02) * t - t;
    m.pendiente = destino - m.x;
    m.quietoHasta = performance.now() + PAUSA_TRAS_USO_MS;
  };

  const alPresionar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const m = mov.current;
    m.pendiente = 0;
    m.arrastre = { id: e.pointerId, inicioX: e.clientX, inicioDesp: m.x, movido: false };
  };

  const alMover = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = mov.current.arrastre;
    if (!a || a.id !== e.pointerId) return;
    const dx = e.clientX - a.inicioX;
    if (!a.movido && Math.abs(dx) > 5) {
      a.movido = true;
      setArrastrando(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Sin captura el arrastre sigue funcionando mientras el puntero esté encima.
      }
    }
    if (a.movido) mov.current.x = a.inicioDesp - dx;
  };

  const alSoltar = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = mov.current;
    if (!m.arrastre || m.arrastre.id !== e.pointerId) return;
    if (m.arrastre.movido) {
      // Al soltar, encaja en la tarjeta más cercana.
      const t = anchoTarjeta();
      m.pendiente = Math.round(m.x / t) * t - m.x;
      m.quietoHasta = performance.now() + PAUSA_TRAS_USO_MS;
    }
    m.arrastre = null;
    setArrastrando(false);
  };

  return (
    <div className="lp-car-marco">
      <button type="button" className="lp-car-flecha izq" onClick={() => mover(-1)} aria-label="Ver agentes anteriores">
        <Flecha dir="izq" />
      </button>
      <button type="button" className="lp-car-flecha der" onClick={() => mover(1)} aria-label="Ver más agentes">
        <Flecha dir="der" />
      </button>
    <div
      className={`lp-car ${arrastrando ? "arrastrando" : ""}`}
      aria-label="Agentes aprendiendo procesos"
      onMouseEnter={() => (mov.current.encima = true)}
      onMouseLeave={() => (mov.current.encima = false)}
      onPointerDown={alPresionar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
    >
      <div className="lp-car-pista" ref={pista}>
        {[0, 1].map((copia) => (
          <div key={copia} ref={copia === 0 ? grupo : undefined} className="lp-car-grupo" aria-hidden={copia === 1 || undefined}>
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
    </div>
  );
}
