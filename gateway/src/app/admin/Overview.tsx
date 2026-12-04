"use client";

/**
 * Portada del panel.
 *
 * Antes, al entrar, se caía directamente sobre un agente concreto — y con
 * varios agentes no había forma de ver el conjunto. Esta vista responde de un
 * vistazo a "¿cómo va todo?": cuáles están listos para responder, cuánto se
 * han usado, cuánto llevan gastado y cuándo fue la última vez.
 *
 * Todo son cifras agregadas: el contenido de las conversaciones no se enseña
 * aquí (ni en ningún sitio del panel).
 */

import { useEffect, useState } from "react";
import { tiempoRelativo } from "../../../widget/AgentChat";
import { CaraAgente } from "./CaraAgente";
import { usePlan } from "./AppDashboard";
import { enlaceWhatsApp } from "./contacto";

export type FilaAgente = {
  id: string;
  name: string;
  slug: string;
  accentColor: string;
  persona?: string | null;
  provider: string;
  model: string;
  active: boolean;
  listo: boolean;
  herramientas: number;
  servidoresMcp: number;
  reglas: number;
  conversaciones: number;
  mensajes: number;
  llamadasHerramienta: number;
  tokens: number;
  contadorActivo: boolean;
  costo: number;
  ultimaActividad: string | null;
};

const numero = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);

const dinero = (n: number) =>
  n === 0 ? "$0" : n < 0.01 ? "<$0.01" : `$${n.toFixed(2)}`;

export function Overview({
  onAbrir,
  onCrear,
}: {
  onAbrir: (id: string) => void;
  onCrear: () => void;
}) {
  const [filas, setFilas] = useState<FilaAgente[] | null>(null);
  const plan = usePlan();
  // Cupo del plan: con él lleno, el botón lleva a mejorar el plan en vez de
  // dejar crear un agente que el servidor va a rechazar.
  const lleno = Boolean(plan && plan.maxAgentes > 0 && plan.agentes >= plan.maxAgentes);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => (r.ok ? r.json() : { agentes: [] }))
      .then((d) => setFilas(d.agentes ?? []))
      .catch(() => setFilas([]));
  }, []);

  if (filas === null) {
    return <p className="hint">Cargando resumen…</p>;
  }

  // Totales de la parte de arriba: la suma de lo que importa.
  const total = {
    agentes: filas.length,
    listos: filas.filter((f) => f.active && f.listo).length,
    conversaciones: filas.reduce((s, f) => s + f.conversaciones, 0),
    llamadas: filas.reduce((s, f) => s + f.llamadasHerramienta, 0),
    costo: filas.reduce((s, f) => s + f.costo, 0),
  };

  return (
    <div className="ov">
      <div className="ov-totales">
        <Total etiqueta="Agentes" valor={String(total.agentes)} />
        <Total
          etiqueta="Listos para responder"
          valor={`${total.listos}/${total.agentes}`}
          alerta={total.listos < total.agentes}
        />
        <Total
          etiqueta="Conversaciones"
          valor={numero(total.conversaciones)}
        />
        <Total etiqueta="Herramientas usadas" valor={numero(total.llamadas)} />
        <Total etiqueta="Costo acumulado" valor={dinero(total.costo)} />
      </div>

      {filas.length === 0 ? (
        <div className="panel-empty ov-vacio">
          <strong>Todavía no hay agentes</strong>
          <span>
            Un agente es un asistente con su propia personalidad, su clave y sus
            herramientas. Crea el primero y podrás integrarlo en cualquier app.
          </span>
          <button className="ov-crear" onClick={onCrear}>
            + Crear el primer agente
          </button>
        </div>
      ) : (
        <>
          <div className="ov-cabecera">
            <h2>
              Tus agentes
              {plan && plan.maxAgentes > 0 && (
                <small className="ov-cupo">
                  {plan.agentes} de {plan.maxAgentes} · plan {plan.nombre}
                </small>
              )}
            </h2>
            {lleno && plan ? (
              <a
                className="ov-crear"
                href={enlaceWhatsApp(`Hola, quiero mejorar mi plan de Bi-Agents (hoy tengo el plan ${plan.nombre}) para crear más agentes.`)}
                target="_blank"
                rel="noopener noreferrer"
                title={`Tu plan ${plan.nombre} permite ${plan.maxAgentes} agentes`}
              >
                Mejorar plan para más agentes
              </a>
            ) : (
              <button className="ov-crear" onClick={onCrear}>
                + Nuevo agente
              </button>
            )}
          </div>

          <div className="ov-grid">
            {filas.map((f) => {
              const problema = !f.active
                ? "desactivado"
                : !f.listo
                  ? "sin clave"
                  : null;
              return (
                <button
                  key={f.id}
                  className="ov-card"
                  onClick={() => onAbrir(f.id)}
                  style={{ borderTopColor: f.accentColor }}
                >
                  <div className="ov-card-top">
                    <CaraAgente persona={f.persona} size={44} accent={f.accentColor} />
                    <div className="ov-card-id">
                      <span className="ov-card-nombre">{f.name}</span>
                      <span className="ov-card-modelo">
                        {f.provider} · {f.model}
                      </span>
                    </div>
                    <span
                      className={`ov-estado ${problema ? "mal" : "bien"}`}
                      title={
                        problema
                          ? `Este agente no puede responder: ${problema}`
                          : "Listo para responder"
                      }
                    >
                      {problema ?? "listo"}
                    </span>
                  </div>

                  <div className="ov-cifras">
                    <Cifra n={f.conversaciones} t="conversaciones" />
                    <Cifra n={f.mensajes} t="mensajes" />
                    <Cifra n={f.llamadasHerramienta} t="herramientas" />
                  </div>

                  <div className="ov-card-pie">
                    <span>
                      {f.herramientas + f.servidoresMcp === 0
                        ? "sin herramientas"
                        : `${f.herramientas} herramientas · ${f.servidoresMcp} MCP`}
                    </span>
                    <span>
                      {f.contadorActivo
                        ? `${numero(f.tokens)} tokens · ${dinero(f.costo)}`
                        : "contador apagado"}
                    </span>
                  </div>

                  <div className="ov-card-fecha">
                    {f.ultimaActividad
                      ? `Última actividad ${tiempoRelativo(f.ultimaActividad)}`
                      : "Sin actividad todavía"}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function Total({
  etiqueta,
  valor,
  alerta,
}: {
  etiqueta: string;
  valor: string;
  alerta?: boolean;
}) {
  return (
    <div className={`ov-total ${alerta ? "alerta" : ""}`}>
      <span className="ov-total-valor">{valor}</span>
      <span className="ov-total-etiqueta">{etiqueta}</span>
    </div>
  );
}

function Cifra({ n, t }: { n: number; t: string }) {
  return (
    <div className="ov-cifra">
      <span className="ov-cifra-n">{numero(n)}</span>
      <span className="ov-cifra-t">{t}</span>
    </div>
  );
}
