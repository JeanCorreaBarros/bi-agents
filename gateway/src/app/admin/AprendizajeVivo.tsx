"use client";

/**
 * Demo animada de "Aprendizaje" en la web pública.
 *
 * Recorre en bucle el ciclo completo y lo sincroniza con la lista de la
 * derecha (01 → 04):
 *  1. Captura: los eventos y funciones aparecen uno a uno mientras graba.
 *  2. Confirma: repasa cada paso contigo, de uno en uno.
 *  3. Convierte: los eventos se transforman en funciones.
 *  4. Ejecuta: recorre el proceso solo y lo guarda como habilidad nueva.
 * Solo se anima mientras está en pantalla.
 */

import { useEffect, useRef, useState } from "react";
import { ELENCO } from "./Personas";

const PROTA = ELENCO[0];

type PasoCaptura = {
  tipo: "evento" | "funcion";
  t: string;
  d: string;
  /** En qué función se convierte un evento en la fase 3. */
  fn?: string;
};

const CAPTURA: PasoCaptura[] = [
  { tipo: "evento", t: "Clic en «Nueva cotización»", d: "CRM · módulo Ventas", fn: "abrirCotizacion()" },
  { tipo: "funcion", t: "buscarCliente({ nit })", d: "Trae la ficha y el historial" },
  { tipo: "evento", t: "Campo «Descuento» = 10 %", d: "Regla: cliente recurrente", fn: "aplicarDescuento(10)" },
  { tipo: "funcion", t: "generarPDF(cotizacion)", d: "Plantilla de la empresa" },
  { tipo: "funcion", t: "enviarCorreo(cliente, pdf)", d: "Con copia al vendedor" },
];

const CICLO = [
  {
    t: "Le muestras cómo se hace",
    d: "Activas el modo aprendizaje y haces la tarea como siempre. El agente captura cada evento: clics, campos, pantallas y datos.",
  },
  {
    t: "Confirma paso a paso",
    d: "Repasa contigo cada paso, uno a uno: qué hiciste, por qué y qué cambia según el caso. Nada queda a la suposición.",
  },
  {
    t: "Lo convierte en funciones",
    d: "Cada paso se vuelve una función con sus parámetros y reglas. El proceso completo queda guardado como una habilidad nueva.",
  },
  {
    t: "Lo ejecuta y sigue mejorando",
    d: "La próxima vez lo hace solo y te pide confirmación donde importa. Si lo corriges, aprende la corrección.",
  },
];

type Fase = "captura" | "confirma" | "convierte" | "ejecuta" | "listo";
type Cuadro = { fase: Fase; i: number; ms: number };

const N = CAPTURA.length;

/** La película completa, cuadro a cuadro. */
const PELICULA: Cuadro[] = [
  ...Array.from({ length: N + 1 }, (_, i) => ({ fase: "captura" as const, i, ms: i === 0 ? 700 : 950 })),
  ...Array.from({ length: N }, (_, i) => ({ fase: "confirma" as const, i, ms: 620 })),
  { fase: "convierte", i: 0, ms: 2000 },
  ...Array.from({ length: N }, (_, i) => ({ fase: "ejecuta" as const, i, ms: 420 })),
  { fase: "listo", i: 0, ms: 3600 },
];

const ETAPA: Record<Fase, number> = { captura: 0, confirma: 1, convierte: 2, ejecuta: 3, listo: 3 };

const ESTADO: Record<Fase, { txt: string; cls: string }> = {
  captura: { txt: "Grabando", cls: "rec" },
  confirma: { txt: "Revisando contigo", cls: "rev" },
  convierte: { txt: "Creando funciones", cls: "fn" },
  ejecuta: { txt: "Ejecutando", cls: "ok" },
  listo: { txt: "Aprendido", cls: "ok" },
};

function Check() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function AprendizajeVivo() {
  const [k, setK] = useState(PELICULA.length - 1);
  const [visible, setVisible] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nodo = caja.current;
    if (!nodo) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const obs = new IntersectionObserver(([x]) => setVisible(x.isIntersecting), { threshold: 0.15 });
    obs.observe(nodo);
    return () => obs.disconnect();
  }, []);

  // Al entrar en pantalla empieza desde el principio.
  useEffect(() => {
    if (visible) setK(0);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setK((x) => (x + 1) % PELICULA.length), PELICULA[k].ms);
    return () => clearTimeout(t);
  }, [k, visible]);

  const { fase, i } = PELICULA[k];
  const etapa = ETAPA[fase];
  const capturados = fase === "captura" ? i : N;
  const convertido = fase === "convierte" || fase === "ejecuta" || fase === "listo";
  const estado = ESTADO[fase];

  return (
    <div className="lp-apr" ref={caja}>
      {/* Grabación: lo que el agente va capturando */}
      <div className={`lp-apr-rec fase-${fase}`} aria-label="Ejemplo de proceso aprendido por un agente">
        <div className="lp-apr-rec-top">
          <span className="lp-apr-av" style={{ background: PROTA.color }}>
            {PROTA.foto && <img src={PROTA.foto} alt="" />}
          </span>
          <div>
            <strong>{PROTA.nombre} está aprendiendo</strong>
            <small>Proceso: Cotización a cliente recurrente</small>
          </div>
          <span className={`lp-apr-live ${estado.cls}`} key={estado.txt}>
            <i aria-hidden /> {estado.txt}
          </span>
        </div>

        <ol className="lp-apr-pasos">
          {CAPTURA.map((c, n) => {
            const visto = n < capturados;
            const grabando = fase === "captura" && n === capturados - 1;
            const confirmando = fase === "confirma" && n === i;
            const confirmado = (fase === "confirma" && n < i) || etapa >= 2;
            const ejecutando = fase === "ejecuta" && n === i;
            const comoFuncion = c.tipo === "evento" && convertido;
            return (
              <li
                key={c.t}
                className={[
                  "lp-apr-paso",
                  comoFuncion ? "funcion convertido" : c.tipo,
                  visto ? "visto" : "",
                  grabando ? "grabando" : "",
                  confirmando ? "confirmando" : "",
                  ejecutando ? "ejecutando" : "",
                ].join(" ")}
              >
                <span className="lp-apr-num">{n + 1}</span>
                <div key={comoFuncion ? "fn" : "ev"} className="lp-apr-paso-txt">
                  <span className="lp-apr-tipo">{comoFuncion || c.tipo === "funcion" ? "Función" : "Evento"}</span>
                  <code>{comoFuncion ? c.fn : c.t}</code>
                  <small>{comoFuncion ? `Antes: ${c.t}` : c.d}</small>
                </div>
                <span className={`lp-apr-ok ${confirmado ? "si" : ""}`}>
                  {grabando ? <i className="lp-apr-rec-dot" /> : <Check />}
                </span>
                {confirmando && <span className="lp-apr-pregunta">¿Correcto? ✓</span>}
              </li>
            );
          })}
        </ol>

        <div className={`lp-apr-fin ${fase === "listo" ? "visto" : ""}`}>
          <span className="lp-ic lp-ic-ok">
            <Check />
          </span>
          <div>
            <strong>Proceso aprendido · {N} pasos</strong>
            <small>Nueva habilidad de {PROTA.nombre}: lista para usar</small>
          </div>
        </div>
      </div>

      {/* Ciclo de aprendizaje, sincronizado con la demo */}
      <ol className="lp-apr-ciclo" style={{ "--etapa": etapa } as React.CSSProperties}>
        {CICLO.map((a, n) => (
          <li key={a.t} className={n === etapa ? "activo" : n < etapa ? "hecho" : ""}>
            <span className="lp-paso-n">0{n + 1}</span>
            <div>
              <h3>{a.t}</h3>
              <p>{a.d}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
