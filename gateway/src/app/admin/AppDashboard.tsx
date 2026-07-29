"use client";

import { useCallback, useEffect, useState } from "react";
import { AgentOrb, tiempoRelativo, type OrbMood } from "../../../widget/AgentChat";
import { MODEL_CATALOG, findModel, estimateCost } from "@/lib/models";
import { CATALOGO_MCP } from "@/lib/mcp-catalog";
import { confirmar, avisar } from "./Avisos";
import { Modal } from "./Modal";
import { WorkflowCanvas } from "./WorkflowCanvas";
import {
  type AppRow,
  type Provider,
  IDLE_ANIMATIONS,
  COLOR_PRESETS,
} from "./types";

/**
 * Vista de una app: el orbe en el centro, sus indicadores alrededor y debajo
 * todos los ajustes agrupados por bloques.
 */
export function AppDashboard({
  app,
  onChange,
}: {
  app: AppRow;
  onChange: () => void;
}) {
  const [liveUsage, setLiveUsage] = useState(app.usageTotal);
  const [demoMood, setDemoMood] = useState<OrbMood>("idle");
  const [verFlujo, setVerFlujo] = useState(false);
  /** Los botones de animación están ocultos hasta que se piden. */
  const [verAnim, setVerAnim] = useState(false);

  const hasKey = app.keys.includes(app.provider);
  const infoModelo = findModel(app.provider, app.model);

  // Consumo en vivo mientras el contador esté activo.
  useEffect(() => {
    setLiveUsage(app.usageTotal);
    if (!app.showUsage) return;
    const id = setInterval(async () => {
      try {
        const r = await fetch(`/api/usage?slug=${app.slug}`);
        const d = await r.json();
        if (d.enabled) setLiveUsage(d.totalTokens);
      } catch {
        /* best-effort */
      }
    }, 4000);
    return () => clearInterval(id);
  }, [app.showUsage, app.slug, app.usageTotal]);

  async function patch(data: Record<string, unknown>) {
    await fetch(`/api/admin/apps/${app.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    onChange();
  }

  return (
    <div className="dash">
      {/* ---------- Escenario: orbe + indicadores ---------- */}
      <section className="stage">
        {/* Arriba a la izquierda, haciendo pareja con el interruptor: las
            animaciones son para probar cómo se ve el agente, no para el día a
            día, así que se piden y se guardan. */}
        <div className="stage-anim">
          <button
            className={`ver-flujo probar-anim ${verAnim ? "abierto" : ""}`}
            onClick={() => {
              setVerAnim((v) => !v);
              if (verAnim) setDemoMood("idle"); // al cerrar, vuelve a reposo
            }}
          >
            {verAnim ? "Ocultar animaciones" : "Probar animaciones"}
          </button>

          {verAnim && (
            <div className="mood-tester">
              {(
                [
                  ["idle", "Reposo"],
                  ["thinking", "Piensa"],
                  ["talking", "Habla"],
                  ["chatting", "Habla solo"],
                  ["happy", "Feliz"],
                  ["sleeping", "Duerme"],
                  ["eating", "Come"],
                  ["studying", "Estudia"],
                ] as [OrbMood, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  className={`mood-btn ${demoMood === m ? "active" : ""}`}
                  onClick={() => setDemoMood(m)}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interruptor maestro, arriba a la derecha: apagado, nadie puede
            usar este agente. Va suelto sobre la tarjeta porque manda sobre
            todo lo demás, no es un ajuste más de una columna. */}
        <label className="switch-card stage-switch">
          <span>
            <strong>Agente activo</strong>
            <em>
              {app.active
                ? "Responde con normalidad."
                : "Apagado: no responde a nadie."}
            </em>
          </span>
          <input
            type="checkbox"
            checked={app.active}
            onChange={(e) => patch({ active: e.target.checked })}
          />
          <span className="switch-ui" aria-hidden />
        </label>

        <div className="stage-side">
          <Stat
            label="Estado"
            value={
              !app.active ? "Desactivado" : hasKey ? "Operativo" : "Sin clave"
            }
            tone={!app.active ? "off" : hasKey ? "ok" : "warn"}
          />
          <Stat label="Modelo" value={app.model} small />
          <Stat label="Proveedor" value={app.provider} small />
        </div>

        <div className="stage-orb">
          <button
            className="orb-rings"
            onClick={() => setVerFlujo(true)}
            title="Ver cómo funciona este agente"
            aria-label="Ver el flujo del agente"
          >
            {/* Órbitas de energía girando alrededor del agente */}
            <span className="orbit o1" style={{ borderColor: app.accentColor }} />
            <span className="orbit o2" style={{ borderColor: app.accentColor }} />
            <span className="orbit o3" style={{ borderColor: app.accentColor }} />
            <span
              className="orb-aura"
              style={{ background: app.accentColor }}
            />
            <AgentOrb size={168} accent={app.accentColor} mood={demoMood} />
          </button>
          <div className="stage-name">{app.name}</div>
          <div className="stage-slug">/{app.slug}</div>
          <button className="ver-flujo" onClick={() => setVerFlujo(true)}>
            Ver cómo funciona
          </button>

          {/* El consumo, debajo del agente: es el dato que más se mira. */}
          <Stat
            label="Tokens usados"
            value={app.showUsage ? liveUsage.toLocaleString() : "—"}
            live={app.showUsage}
            foot={
              app.showUsage && infoModelo
                ? `≈ $${estimateCost(infoModelo, liveUsage).toFixed(4)} USD`
                : undefined
            }
          />

        </div>

        <div className="stage-side">
          <Stat
            label="Herramientas"
            value={String(app.tools.filter((t) => t.enabled).length)}
            small
            foot={
              app.tools.some((t) => !t.enabled)
                ? `${app.tools.filter((t) => !t.enabled).length} desconectadas`
                : undefined
            }
          />
          <Stat
            label="Servidores MCP"
            value={
              app.mcpServers.length === 0
                ? "Ninguno"
                : String(app.mcpServers.filter((s) => s.enabled).length)
            }
            small
            tone={app.mcpServers.some((s) => s.enabled) ? "ok" : undefined}
            // Los nombres, para saber cuáles son sin abrir la tarjeta.
            foot={
              app.mcpServers.length
                ? app.mcpServers
                    .map((s) => (s.enabled ? s.name : `${s.name} (off)`))
                    .join(", ")
                : undefined
            }
          />
          <Stat
            label="Proactividad"
            value={app.proactive ? `${app.rules.length} reglas` : "Apagada"}
            small
            tone={app.proactive ? "ok" : undefined}
          />
        </div>
      </section>

      {verFlujo && (
        <WorkflowCanvas
          app={app}
          onClose={() => setVerFlujo(false)}
          onChange={onChange}
        />
      )}

      {/* ---------- Ajustes (tarjetas reordenables) ---------- */}
      <PanelBoard
        panels={[
          {
            id: "identidad",
            title: "Identidad y comportamiento",
            wide: true,
            body: <GeneralPanel app={app} onChange={onChange} />,
          },
          {
            id: "apariencia",
            title: "Apariencia",
            body: <AppearancePanel app={app} patch={patch} />,
          },
          {
            id: "vida",
            title: "Vida del orbe",
            body: <IdlePanel app={app} patch={patch} />,
          },
          {
            id: "clave",
            title: "Clave de API",
            body: <KeyPanel app={app} onChange={onChange} />,
          },
          {
            id: "capacidades",
            title: "Capacidades",
            body: (
              <>
                <Toggle
                  label="Adjuntar imágenes"
                  hint="El usuario puede enviar fotos (requiere modelo con visión)."
                  checked={app.allowImages}
                  onChange={(v) => patch({ allowImages: v })}
                />
                <Toggle
                  label="Dictado por voz"
                  hint="Botón de micrófono para hablar en vez de escribir."
                  checked={app.allowVoice}
                  onChange={(v) => patch({ allowVoice: v })}
                />
              </>
            ),
          },
          {
            id: "proactividad",
            title: "Proactividad",
            body: <ProactivePanel app={app} onChange={onChange} patch={patch} />,
          },
          {
            id: "herramientas",
            title: "Herramientas",
            body: <ToolsPanel app={app} onChange={onChange} />,
          },
          {
            id: "mcp",
            title: "Servidores MCP",
            body: <McpPanel app={app} onChange={onChange} />,
          },
          {
            id: "auditoria",
            title: "Auditoría de herramientas",
            body: <AuditPanel app={app} />,
          },
          {
            id: "escritorio",
            title: "App de escritorio",
            body: <EscritorioPanel app={app} />,
          },
          {
            id: "api",
            title: "API para otras apps",
            body: <ApiPanel app={app} />,
          },
          {
            id: "longitud",
            title: "Longitud y costo",
            body: <LongitudPanel app={app} patch={patch} />,
          },
          {
            id: "historial",
            title: "Historial",
            body: <HistorialPanel app={app} patch={patch} />,
          },
          {
            id: "proteccion",
            title: "Moderación y respaldo",
            body: <ProteccionPanel app={app} patch={patch} />,
          },
          {
            id: "seguridad",
            title: "Seguridad",
            body: <SecurityPanel app={app} onChange={onChange} />,
          },
          {
            id: "desarrollo",
            title: "Desarrollo",
            body: (
              <>
                <Toggle
                  label="Contador de tokens"
                  hint="Registra el consumo. Desactívalo en producción."
                  checked={app.showUsage}
                  onChange={(v) => patch({ showUsage: v })}
                />
                <details className="token">
                  <summary>appToken (para integrar esta app)</summary>
                  <code>{app.appToken}</code>
                </details>
              </>
            ),
          },
          {
            id: "peligrosa",
            title: "Zona peligrosa",
            body: (
              <>
                <p className="hint" style={{ marginTop: 0 }}>
                  Elimina la app junto con su clave, herramientas y reglas. No
                  se puede deshacer.
                </p>
                <button
                  className="danger"
                  onClick={async () => {
                    const ok = await confirmar({
                      titulo: `¿Eliminar el agente "${app.name}"?`,
                      detalle:
                        "Se borra su configuración, sus claves, sus herramientas y su historial. No se puede deshacer.",
                      aceptar: "Eliminar agente",
                      peligro: true,
                    });
                    if (!ok) return;
                    await fetch(`/api/admin/apps/${app.id}`, {
                      method: "DELETE",
                    });
                    onChange();
                  }}
                >
                  Eliminar app
                </button>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

/* ---------- Indicador del escenario ---------- */

function Stat({
  label,
  value,
  small,
  tone,
  live,
  foot,
}: {
  label: string;
  value: string;
  small?: boolean;
  tone?: "ok" | "warn" | "off";
  live?: boolean;
  foot?: string;
}) {
  return (
    <div className={`stat ${tone ? "stat-" + tone : ""}`}>
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${small ? "sm" : ""}`}>
        {live && <span className="live-dot" />}
        {value}
      </div>
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}

/* ---------- Tablero de tarjetas reordenables ---------- */

type PanelDef = {
  id: string;
  title: string;
  wide?: boolean;
  body: React.ReactNode;
};

/**
 * Permite arrastrar las tarjetas para colocarlas a gusto. El orden se guarda
 * en el perfil del administrador, así que se mantiene entre sesiones y
 * navegadores.
 */
const COLUMNAS = 3;

function PanelBoard({ panels }: { panels: PanelDef[] }) {
  /** Reparto guardado: para cada tarjeta, en qué columna está y en qué orden. */
  const [cols, setCols] = useState<string[][] | null>(null);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  /** Dónde se insertaría: `${columna}:${índice}`. */
  const [marca, setMarca] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);

  // Reparto por defecto: se van llenando las columnas por turnos.
  function porDefecto(): string[][] {
    const c: string[][] = Array.from({ length: COLUMNAS }, () => []);
    panels.forEach((p, i) => c[i % COLUMNAS].push(p.id));
    return c;
  }

  useEffect(() => {
    fetch("/api/admin/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const crudo: string[] = d?.panelOrder ?? [];
        if (crudo.length === 0) {
          setCols(porDefecto());
          return;
        }
        const c: string[][] = Array.from({ length: COLUMNAS }, () => []);
        const vistos = new Set<string>();
        for (const entrada of crudo) {
          const [id, col] = entrada.split(":");
          if (!panels.some((p) => p.id === id)) continue; // tarjeta que ya no existe
          const idx = Math.min(COLUMNAS - 1, Math.max(0, Number(col) || 0));
          c[idx].push(id);
          vistos.add(id);
        }
        // Las tarjetas nuevas (aún sin sitio) van a la columna más corta.
        panels
          .filter((p) => !vistos.has(p.id))
          .forEach((p) => {
            const corta = c.reduce(
              (min, col, i) => (col.length < c[min].length ? i : min),
              0,
            );
            c[corta].push(p.id);
          });
        setCols(c);
      })
      .catch(() => setCols(porDefecto()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function guardar(nuevo: string[][]) {
    setCols(nuevo);
    const plano = nuevo.flatMap((col, i) => col.map((id) => `${id}:${i}`));
    await fetch("/api/admin/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ panelOrder: plano }),
    }).catch(() => {});
    setGuardado(true);
    setTimeout(() => setGuardado(false), 1800);
  }

  /** Mueve la tarjeta a la columna y posición indicadas. */
  function mover(id: string, colDestino: number, indice: number) {
    if (!cols) return;
    const copia = cols.map((c) => [...c]);

    // Quitarla de donde estaba
    let ajuste = 0;
    for (let c = 0; c < copia.length; c++) {
      const i = copia[c].indexOf(id);
      if (i >= 0) {
        copia[c].splice(i, 1);
        // Si sale de la misma columna y por encima del destino, el índice baja
        if (c === colDestino && i < indice) ajuste = 1;
        break;
      }
    }

    copia[colDestino].splice(indice - ajuste, 0, id);
    guardar(copia);
  }

  const porId = new Map(panels.map((p) => [p.id, p]));

  if (!cols) return null;

  return (
    <>
      <div className="board-bar">
        <span className="hint" style={{ margin: 0 }}>
          Arrastra las tarjetas por su cabecera y suéltalas donde quieras. Cada
          columna las apila sin dejar huecos.
        </span>
        <span className="board-actions">
          {guardado && <span className="msg">Guardado ✓</span>}
          <button className="ghost" onClick={() => guardar(porDefecto())}>
            Restablecer diseño
          </button>
        </span>
      </div>

      <div className={`board ${arrastrando ? "board-moving" : ""}`}>
        {cols.map((col, ci) => (
          <div
            key={ci}
            className="board-col"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain") || arrastrando;
              // Soltar en el hueco final de la columna
              if (id) mover(id, ci, col.length);
              setArrastrando(null);
              setMarca(null);
            }}
          >
            {col.map((id, i) => {
              const p = porId.get(id);
              if (!p) return null;
              const claveMarca = `${ci}:${i}`;
              return (
                <div key={id} className="board-slot">
                  {/* Zona de inserción encima de cada tarjeta */}
                  <div
                    className={`drop-line ${marca === claveMarca ? "on" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (arrastrando) setMarca(claveMarca);
                    }}
                    onDragLeave={() =>
                      setMarca((m) => (m === claveMarca ? null : m))
                    }
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const dragged =
                        e.dataTransfer.getData("text/plain") || arrastrando;
                      if (dragged) mover(dragged, ci, i);
                      setArrastrando(null);
                      setMarca(null);
                    }}
                  />

                  <section
                    className={`panel ${arrastrando === p.id ? "panel-dragging" : ""}`}
                  >
                    <div className="panel-head">
                      <h3
                        className="panel-title"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", p.id);
                          e.dataTransfer.effectAllowed = "move";
                          setArrastrando(p.id);
                        }}
                        onDragEnd={() => {
                          setArrastrando(null);
                          setMarca(null);
                        }}
                        title="Arrastra para mover esta tarjeta"
                      >
                        <span className="drag-handle" aria-hidden="true">
                          <svg width="12" height="16" viewBox="0 0 12 16" fill="none">
                            {[3, 8, 13].map((y) =>
                              [3, 9].map((x) => (
                                <circle
                                  key={`${x}-${y}`}
                                  cx={x}
                                  cy={y}
                                  r="1.4"
                                  fill="currentColor"
                                />
                              )),
                            )}
                          </svg>
                        </span>
                        {p.title}
                      </h3>
                    </div>
                    {p.body}
                  </section>
                </div>
              );
            })}

            {/* Zona final: soltar al pie de la columna */}
            <div
              className={`drop-end ${marca === `${ci}:end` ? "on" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (arrastrando) setMarca(`${ci}:end`);
              }}
              onDragLeave={() =>
                setMarca((m) => (m === `${ci}:end` ? null : m))
              }
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const id = e.dataTransfer.getData("text/plain") || arrastrando;
                if (id) mover(id, ci, col.length);
                setArrastrando(null);
                setMarca(null);
              }}
            />
          </div>
        ))}
      </div>
    </>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span className="toggle-texts">
        <span className="toggle-label">{label}</span>
        <span className="toggle-hint">{hint}</span>
      </span>
      <span className={`switch ${checked ? "on" : ""}`}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="switch-knob" />
      </span>
    </label>
  );
}

/* ---------- bloques ---------- */

function GeneralPanel({
  app,
  onChange,
}: {
  app: AppRow;
  onChange: () => void;
}) {
  const [name, setName] = useState(app.name);
  const [provider, setProvider] = useState<Provider>(app.provider);
  const [model, setModel] = useState(app.model);
  const [temperature, setTemperature] = useState(app.temperature);
  const [systemPrompt, setSystemPrompt] = useState(app.systemPrompt);
  const [msg, setMsg] = useState("");

  return (
    <>
      <div className="grid2">
        <label>
          Nombre
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Proveedor
          <select
            value={provider}
            onChange={(e) => {
              const p = e.target.value as Provider;
              setProvider(p);
              // Al cambiar de proveedor, propone el modelo recomendado.
              setModel(MODEL_CATALOG[p][1]?.id ?? MODEL_CATALOG[p][0].id);
            }}
          >
            <option value="anthropic">anthropic (Claude)</option>
            <option value="openai">openai</option>
          </select>
        </label>
      </div>

      <ModelPicker provider={provider} model={model} onPick={setModel} />

      <label style={{ marginTop: 12 }}>
        Temperatura ({temperature})
        <input
          type="range"
          min={0}
          max={1}
          step={0.1}
          value={temperature}
          onChange={(e) => setTemperature(parseFloat(e.target.value))}
        />
      </label>
      <label>
        Prompt de sistema
        <textarea
          rows={5}
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
        />
      </label>
      <div className="row-actions">
        <button
          onClick={async () => {
            const res = await fetch(`/api/admin/apps/${app.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name,
                provider,
                model,
                temperature,
                systemPrompt,
              }),
            });
            setMsg(res.ok ? "Guardado ✓" : "Error: " + (await res.text()));
            onChange();
          }}
        >
          Guardar
        </button>
        {msg && <span className="msg">{msg}</span>}
      </div>
    </>
  );
}

/** Elegir modelo viendo lo que cuesta cada uno. */
function ModelPicker({
  provider,
  model,
  onPick,
}: {
  provider: Provider;
  model: string;
  onPick: (id: string) => void;
}) {
  const lista = MODEL_CATALOG[provider];
  const enCatalogo = lista.some((m) => m.id === model);

  return (
    <div className="model-picker">
      <div className="model-picker-head">
        <span>Modelo</span>
        <span className="hint" style={{ margin: 0 }}>
          precio por millón de tokens (entrada / salida)
        </span>
      </div>

      <div className="model-list">
        {lista.map((m) => {
          const activo = m.id === model;
          const barato = m.id === lista[0].id;
          return (
            <button
              key={m.id}
              type="button"
              className={`model-row ${activo ? "active" : ""}`}
              onClick={() => onPick(m.id)}
            >
              <span className={`model-radio ${activo ? "on" : ""}`} />
              <span className="model-info">
                <span className="model-row-top">
                  <span className="model-name">{m.label}</span>
                  {barato && <span className="pill ok">más barato</span>}
                  <span className="model-price">
                    ${m.inPrice.toFixed(2)} <em>/</em> ${m.outPrice.toFixed(2)}
                  </span>
                </span>
                <span className="model-hint">{m.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <label style={{ marginTop: 10 }}>
        {enCatalogo ? "O escribe otro modelo" : "Modelo personalizado"}
        <input
          value={model}
          onChange={(e) => onPick(e.target.value)}
          placeholder="id-del-modelo"
        />
      </label>
      <p className="hint">
        Precios orientativos (julio 2026). Contrasta con la web del proveedor
        antes de decidir por costo.
      </p>
    </div>
  );
}

function AppearancePanel({
  app,
  patch,
}: {
  app: AppRow;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const [color, setColor] = useState(app.accentColor);

  function elegirColor(hex: string) {
    setColor(hex);
    patch({ accentColor: hex });
  }

  return (
    <>
      <div className="color-head">
        <span className="toggle-label">Color del agente</span>
        <span className="color-current" style={{ background: color }} />
      </div>

      <div className="color-grid">
        {COLOR_PRESETS.map((c) => (
          <button
            key={c.hex}
            type="button"
            title={c.name}
            aria-label={c.name}
            className={`color-dot ${c.hex.toLowerCase() === color.toLowerCase() ? "active" : ""}`}
            style={{ background: c.hex }}
            onClick={() => elegirColor(c.hex)}
          />
        ))}
      </div>

      <label className="color-label">
        O elige uno a medida
        <input
          type="color"
          value={color}
          onChange={(e) => elegirColor(e.target.value)}
        />
      </label>

      <p className="hint">
        El color se aplica al orbe, a las burbujas del usuario y a los botones
        del widget.
      </p>
    </>
  );
}

function IdlePanel({
  app,
  patch,
}: {
  app: AppRow;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const activas = new Set(
    (app.idleAnimations ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  );

  function alternar(id: string, on: boolean) {
    const set = new Set(activas);
    if (on) set.add(id);
    else set.delete(id);
    patch({ idleAnimations: Array.from(set).join(",") });
  }

  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        Cada cierto tiempo, si nadie usa el chat, el orbe hace algo por su
        cuenta.
      </p>
      {IDLE_ANIMATIONS.map((a) => (
        <Toggle
          key={a.id}
          label={a.label}
          hint={a.hint}
          checked={activas.has(a.id)}
          onChange={(v) => alternar(a.id, v)}
        />
      ))}
    </>
  );
}

function KeyPanel({ app, onChange }: { app: AppRow; onChange: () => void }) {
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const hasKey = app.keys.includes(app.provider);

  return (
    <>
      <div className="key-head">
        <strong>{app.provider}</strong>
        <span className={hasKey ? "pill ok" : "pill warn"}>
          {hasKey ? "configurada ✓" : "sin clave"}
        </span>
      </div>
      <div className="key-row">
        <input
          type="password"
          placeholder={app.provider === "anthropic" ? "sk-ant-…" : "sk-…"}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <button
          disabled={!key.trim()}
          onClick={async () => {
            const res = await fetch(`/api/admin/apps/${app.id}/key`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ provider: app.provider, key }),
            });
            setKey("");
            setMsg(res.ok ? "Guardada (cifrada) ✓" : "Error");
            onChange();
          }}
        >
          Guardar
        </button>
      </div>
      {hasKey && (
        <button
          className="ghost"
          style={{ marginTop: 8 }}
          onClick={async () => {
            await fetch(
              `/api/admin/apps/${app.id}/key?provider=${app.provider}`,
              { method: "DELETE" },
            );
            onChange();
          }}
        >
          Quitar clave
        </button>
      )}
      {msg && <span className="msg">{msg}</span>}
      <p className="hint">Se cifra en el servidor. Nunca se muestra en claro.</p>
    </>
  );
}

function ProactivePanel({
  app,
  onChange,
  patch,
}: {
  app: AppRow;
  onChange: () => void;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const [cooldown, setCooldown] = useState(app.proactiveCooldownSec);
  const [open, setOpen] = useState(false);
  const [eventType, setEventType] = useState("");
  const [instruction, setInstruction] = useState("");
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);

  return (
    <>
      <Toggle
        label="Recomendaciones proactivas"
        hint="El agente avisa solo cuando tu app reporta un evento relevante."
        checked={app.proactive}
        onChange={(v) => patch({ proactive: v })}
      />

      {app.proactive && (
        <>
          <label className="cooldown-label">
            Espera mínima entre sugerencias: {cooldown}s
            <input
              type="range"
              min={0}
              max={600}
              step={30}
              value={cooldown}
              onChange={(e) => setCooldown(parseInt(e.target.value, 10))}
              onMouseUp={() => patch({ proactiveCooldownSec: cooldown })}
              onTouchEnd={() => patch({ proactiveCooldownSec: cooldown })}
            />
          </label>

          {app.rules.length === 0 && !open && (
            <div className="panel-empty">
              <strong>Sin reglas</strong>
              <span>
                Cada regla dice qué tipo de evento merece una recomendación. Sin
                ninguna, los eventos que envíe tu app se registran pero no
                generan nada.
              </span>
            </div>
          )}

          {app.rules.length > 0 && (
            <ul className="tool-list">
              {app.rules.map((r) => (
                <li key={r.eventType}>
                  <div>
                    <code>{r.eventType}</code>
                    <span className="tool-desc">{r.instruction}</span>
                  </div>
                  <button
                    className="ghost"
                    onClick={async () => {
                      await fetch(
                        `/api/admin/apps/${app.id}/rules?eventType=${encodeURIComponent(r.eventType)}`,
                        { method: "DELETE" },
                      );
                      onChange();
                    }}
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button className="ghost" onClick={() => setOpen(true)}>
            + Añadir regla
          </button>

          {open && (
            <Modal
              title="Nueva regla de proactividad"
              subtitle="Define qué evento merece que el agente diga algo."
              submitLabel="Guardar regla"
              submitting={guardando}
              onClose={() => {
                setOpen(false);
                setMsg("");
              }}
              onSubmit={async (e) => {
                e.preventDefault();
                setMsg("");
                setGuardando(true);
                const res = await fetch(`/api/admin/apps/${app.id}/rules`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ eventType, instruction }),
                });
                setGuardando(false);
                if (res.ok) {
                  setEventType("");
                  setInstruction("");
                  setOpen(false);
                  onChange();
                } else setMsg("Error: " + (await res.text()));
              }}
            >
              <label>
                Tipo de evento
                <input
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  placeholder="carrito_abandonado"
                  required
                  autoFocus
                />
              </label>
              <p className="hint" style={{ marginTop: 0 }}>
                El mismo identificador que enviará tu app a{" "}
                <code>/api/events</code>.
              </p>

              <label style={{ marginTop: 14 }}>
                Qué debe evaluar
                <textarea
                  rows={5}
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder="Si el carrito supera $50 y lleva más de 10 minutos parado, ofrece ayuda para completar la compra. Si es de menos de $20, no digas nada."
                  required
                />
              </label>
              <p className="hint" style={{ marginTop: 0 }}>
                Indica también <strong>cuándo NO</strong> hacerlo: el agente
                puede descartar el evento, y eso evita interrumpir sin motivo.
              </p>

              {msg && <p className="err">{msg}</p>}
            </Modal>
          )}
        </>
      )}
    </>
  );
}

const SCHEMA_PLACEHOLDER = `{
  "type": "object",
  "properties": {
    "id": { "type": "string", "description": "Identificador" }
  },
  "required": ["id"]
}`;

function ToolsPanel({ app, onChange }: { app: AppRow; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [schema, setSchema] = useState(SCHEMA_PLACEHOLDER);
  const [requiredScope, setRequiredScope] = useState("");
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);

  return (
    <>
      {app.tools.length === 0 && !open && (
        <div className="panel-empty">
          <strong>Sin herramientas</strong>
          <span>
            Las herramientas permiten que el agente consulte datos reales de tu
            app (un pedido, un plano, un inventario) en vez de responder solo
            con lo que sabe.
          </span>
        </div>
      )}

      {app.tools.length > 0 && (
        <ul className="tool-list">
          {app.tools.map((t) => (
            <li key={t.name}>
              <div>
                <code>{t.name}</code>
                <span className="tool-desc">{t.description}</span>
                <span className="tool-ep">
                  {t.endpoint}
                  {t.requiredScope ? ` · 🔒 ${t.requiredScope}` : ""}
                </span>
              </div>
              <button
                className="ghost"
                onClick={async () => {
                  await fetch(
                    `/api/admin/apps/${app.id}/tools?name=${encodeURIComponent(t.name)}`,
                    { method: "DELETE" },
                  );
                  onChange();
                }}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      <button className="ghost" onClick={() => setOpen(true)}>
        + Añadir herramienta
      </button>

      {open && (
        <Modal
          wide
          title="Nueva herramienta"
          subtitle="Permite que el agente consulte datos reales de tu aplicación."
          submitLabel="Guardar herramienta"
          submitting={guardando}
          onClose={() => {
            setOpen(false);
            setMsg("");
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg("");
            setGuardando(true);
            const res = await fetch(`/api/admin/apps/${app.id}/tools`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name, description, endpoint, schema, requiredScope }),
            });
            setGuardando(false);
            if (res.ok) {
              setName("");
              setDescription("");
              setEndpoint("");
              setSchema(SCHEMA_PLACEHOLDER);
              setRequiredScope("");
              setOpen(false);
              onChange();
            } else setMsg("Error: " + (await res.text()));
          }}
        >
          <div className="grid2">
            <label>
              Nombre
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="consultar_pedido"
                required
                autoFocus
              />
            </label>
            <label>
              Endpoint que llamará el gateway
              <input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://miapp.com/api/tools/pedido"
                required
              />
            </label>
          </div>

          <label>
            Descripción — cuándo debe usarla
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Consulta el estado de un pedido por su número. Úsala cuando el usuario pregunte por la entrega."
              required
            />
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            Es lo que lee el agente para decidir si la usa. Sé explícito sobre
            <strong> cuándo</strong>, no solo sobre qué hace.
          </p>

          <label style={{ marginTop: 14 }}>
            Permiso requerido (opcional)
            <input
              value={requiredScope}
              onChange={(e) => setRequiredScope(e.target.value)}
              placeholder="orders:view"
            />
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            Si lo pones, solo la verán los usuarios cuyo servidor mande ese
            permiso en <code>x-user-scopes</code> (o <code>*</code>). Vacío =
            disponible para todos.
          </p>

          <label style={{ marginTop: 14 }}>
            Parámetros (JSON Schema)
            <textarea
              rows={9}
              value={schema}
              onChange={(e) => setSchema(e.target.value)}
              spellCheck={false}
              style={{ fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}
            />
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            El gateway hará <code>POST</code> a tu endpoint con{" "}
            <code>{`{ args: { … } }`}</code>.
          </p>

          {msg && <p className="err">{msg}</p>}
        </Modal>
      )}
    </>
  );
}

/**
 * Auditoría de herramientas (F5): quién ejecutó qué, cuándo y si salió bien.
 * Solo lectura — el contenido de las conversaciones no aparece aquí.
 */
function AuditPanel({ app }: { app: AppRow }) {
  const [llamadas, setLlamadas] = useState<
    | {
        userKey: string | null;
        tool: string;
        args: string | null;
        ok: boolean;
        ms: number;
        createdAt: string;
      }[]
    | null
  >(null);

  const cargar = useCallback(() => {
    fetch(`/api/admin/apps/${app.id}/toolcalls`)
      .then((r) => (r.ok ? r.json() : { llamadas: [] }))
      .then((d) => setLlamadas(d.llamadas ?? []))
      .catch(() => setLlamadas([]));
  }, [app.id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (llamadas === null) return <p className="hint">Cargando auditoría…</p>;

  return (
    <>
      {llamadas.length === 0 ? (
        <div className="panel-empty">
          <strong>Sin ejecuciones registradas</strong>
          <span>
            Cuando el agente use una herramienta (REST o MCP), aquí quedará
            quién la llamó, con qué argumentos y si respondió bien.
          </span>
        </div>
      ) : (
        <ul className="tool-list">
          {llamadas.map((c, i) => (
            <li key={i}>
              <div>
                <code>
                  {c.ok ? "✓" : "✗"} {c.tool}
                </code>
                <span className="tool-desc">
                  {c.userKey ?? "sin identidad"} · {tiempoRelativo(c.createdAt)} ·{" "}
                  {c.ms} ms
                </span>
                {c.args && c.args !== "{}" && (
                  <span className="tool-ep">{c.args.slice(0, 120)}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <button className="ghost" onClick={cargar}>
        Actualizar
      </button>
    </>
  );
}

/**
 * App de escritorio (F11).
 *
 * El código de vinculación existe para que quien instale la app no tenga que
 * teclear la dirección del gateway ni pegar una clave: copia una cadena y
 * listo. Cada código crea una clave NUEVA, así cada equipo tiene la suya y se
 * le puede revocar por separado.
 */
function EscritorioPanel({ app }: { app: AppRow }) {
  const [codigo, setCodigo] = useState<string | null>(null);
  const [equipo, setEquipo] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [generando, setGenerando] = useState(false);

  // Los instaladores se sirven desde el propio gateway (public/descargas).
  // Se consulta cuáles hay de verdad, para no ofrecer una descarga rota.
  const [instaladores, setInstaladores] = useState<
    { id: string; sistema: string; url: string; mb: number }[] | null
  >(null);

  useEffect(() => {
    fetch("/api/admin/descargas")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setInstaladores(d.instaladores))
      .catch(() => setInstaladores([]));
  }, []);

  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        El agente vive en el escritorio: un orbe que flota sobre las ventanas y
        se abre con un clic. No necesita navegador.
      </p>

      <h4 className="sub-title">1 · Instalar</h4>
      {instaladores === null && <p className="hint">Buscando instaladores…</p>}

      {instaladores?.length === 0 && (
        <p className="hint" style={{ marginTop: 0 }}>
          No hay ningún instalador en <code>public/descargas</code>. Genéralo
          con <code>npm run build:win</code> dentro de <code>desktop/</code>.
        </p>
      )}

      <div className="row-actions">
        {instaladores?.map((i) => (
          <a key={i.id} className="boton-descarga" href={i.url} download>
            ⬇ Descargar para {i.sistema}
            <em>{i.mb} MB</em>
          </a>
        ))}
      </div>

      <h4 className="sub-title">2 · Vincular con este agente</h4>
      <p className="hint" style={{ marginTop: 0 }}>
        Al abrir la app por primera vez, pega este código y queda conectada a{" "}
        <strong>{app.name}</strong>. No hace falta escribir nada más.
      </p>

      <label>
        Nombre del equipo (para reconocerlo luego)
        <input
          value={equipo}
          onChange={(e) => setEquipo(e.target.value)}
          placeholder="Portátil de Jean"
        />
      </label>

      <button
        disabled={generando}
        onClick={async () => {
          setGenerando(true);
          const r = await fetch(`/api/admin/apps/${app.id}/desktop`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ equipo }),
          });
          setGenerando(false);
          if (r.ok) setCodigo((await r.json()).codigo);
        }}
      >
        {generando ? "Generando…" : "Generar código de vinculación"}
      </button>

      {codigo && (
        <div className="clave-nueva">
          <strong>Pega esto en la app al abrirla</strong>
          <code>{codigo}</code>
          <span>
            Lleva dentro una clave de API nueva. Trátalo como una contraseña:
            quien lo tenga puede usar este agente. Se puede revocar desde la
            tarjeta <b>API para otras apps</b>.
          </span>
          <div className="row-actions">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(codigo);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2000);
              }}
            >
              {copiado ? "Copiado ✓" : "Copiar código"}
            </button>
          </div>
        </div>
      )}

      <p className="hint">
        Genera uno por cada equipo. Así, si pierdes un portátil, revocas solo
        esa clave y los demás siguen funcionando.
      </p>
    </>
  );
}

/**
 * API para otras apps (F10).
 *
 * Cada clave es de un consumidor. Se enseña UNA vez al crearla y después solo
 * queda su hash, así que "perdí la clave" se resuelve revocando y dando otra
 * — que es lo que debe pasar con un secreto perdido.
 */
function ApiPanel({ app }: { app: AppRow }) {
  type Clave = {
    id: string;
    name: string;
    keyPrefix: string;
    enabled: boolean;
    lastUsedAt: string | null;
  };
  const [claves, setClaves] = useState<Clave[] | null>(null);
  const [nombre, setNombre] = useState("");
  const [nueva, setNueva] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch(`/api/admin/apps/${app.id}/consumers`);
    if (r.ok) setClaves((await r.json()).claves);
  }, [app.id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const base =
    typeof window !== "undefined" ? window.location.origin : "https://tu-gateway";

  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        Otras apps pueden usar este agente desde su propio chat. La API habla el
        mismo formato que OpenAI, así que sus clientes solo cambian la URL y la
        clave.
      </p>

      <div className="wf-campo">
        <span>URL base</span>
        <code>{base}/v1</code>
      </div>
      <p className="hint" style={{ marginTop: 0 }}>
        El modelo, el prompt y las herramientas los sigues decidiendo tú aquí.
        Si el cliente manda <code>model</code> o <code>temperature</code>, se
        ignoran — si no, podría apuntar al modelo más caro.
      </p>

      {nueva && (
        <div className="clave-nueva">
          <strong>Copia esta clave ahora</strong>
          <code>{nueva}</code>
          <span>
            Es la única vez que se muestra. Después solo queda su huella; si se
            pierde, hay que revocarla y crear otra.
          </span>
          <div className="row-actions">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(nueva);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2000);
              }}
            >
              {copiado ? "Copiada ✓" : "Copiar"}
            </button>
            <button className="ghost" onClick={() => setNueva(null)}>
              Ya la guardé
            </button>
          </div>
        </div>
      )}

      {claves?.length === 0 && !nueva && (
        <div className="panel-empty">
          <strong>Sin claves</strong>
          <span>
            Crea una por cada app o cliente que vaya a conectarse. Así puedes
            cortarle el acceso a uno sin afectar a los demás.
          </span>
        </div>
      )}

      {claves && claves.length > 0 && (
        <ul className="tool-list">
          {claves.map((c) => (
            <li key={c.id}>
              <div>
                <code>{c.name}</code>
                <span className="tool-ep">{c.keyPrefix}</span>
                <span className="tool-desc">
                  {c.enabled ? "activa" : "desactivada"} ·{" "}
                  {c.lastUsedAt
                    ? `usada ${new Date(c.lastUsedAt).toLocaleDateString()}`
                    : "sin usar todavía"}
                </span>
              </div>
              <div className="mcp-acciones">
                <button
                  className="ghost"
                  onClick={async () => {
                    await fetch(`/api/admin/apps/${app.id}/consumers`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        consumerId: c.id,
                        enabled: !c.enabled,
                      }),
                    });
                    cargar();
                  }}
                >
                  {c.enabled ? "Desactivar" : "Activar"}
                </button>
                <button
                  className="ghost"
                  onClick={async () => {
                    const ok = await confirmar({
                      titulo: `¿Revocar la clave "${c.name}"?`,
                      detalle:
                        "Quien la esté usando dejará de poder hablar con este agente. Las demás claves siguen funcionando.",
                      aceptar: "Revocar clave",
                      peligro: true,
                    });
                    if (!ok) return;
                    await fetch(
                      `/api/admin/apps/${app.id}/consumers?consumerId=${c.id}`,
                      { method: "DELETE" },
                    );
                    cargar();
                  }}
                >
                  Revocar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <label style={{ marginTop: 10 }}>
        Nombre de la nueva clave
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Frontend de Juan"
        />
      </label>
      <button
        disabled={!nombre.trim()}
        onClick={async () => {
          const r = await fetch(`/api/admin/apps/${app.id}/consumers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: nombre }),
          });
          if (r.ok) {
            setNueva((await r.json()).clave);
            setNombre("");
            cargar();
          }
        }}
      >
        + Crear clave
      </button>

      <details className="token" style={{ marginTop: 12 }}>
        <summary>Cómo se conecta el cliente</summary>
        <code>
          {`curl ${base}/v1/chat/completions \\
  -H "Authorization: Bearer agk_..." \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":"Hola"}]}'`}
        </code>
      </details>
    </>
  );
}

/**
 * Longitud de las respuestas (F9).
 *
 * Es la tarjeta que más ahorra: los tokens de SALIDA cuestan varias veces más
 * que los de entrada (en GPT-5 Nano, ocho veces), así que quitar el relleno de
 * cada respuesta se nota en la factura mucho antes que cualquier otra cosa.
 */
function LongitudPanel({
  app,
  patch,
}: {
  app: AppRow;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const [tope, setTope] = useState(app.maxOutputTokens);
  const info = findModel(app.provider, app.model);

  const ESTILOS: { id: string; label: string; hint: string }[] = [
    {
      id: "breve",
      label: "Breve",
      hint: "1-3 frases, sin saludos ni listas de lo que sabe hacer. Lo más barato.",
    },
    {
      id: "normal",
      label: "Normal",
      hint: "Sin instrucciones extra: responde como diga tu prompt de sistema.",
    },
    {
      id: "detallado",
      label: "Detallado",
      hint: "Explica y pone ejemplos. Útil para soporte técnico; gasta más.",
    },
  ];

  return (
    <>
      <label>Estilo de respuesta</label>
      <div className="estilo-ops">
        {ESTILOS.map((e) => (
          <button
            key={e.id}
            className={`estilo-op ${app.responseStyle === e.id ? "activo" : ""}`}
            onClick={() => patch({ responseStyle: e.id })}
          >
            <strong>{e.label}</strong>
            <span>{e.hint}</span>
          </button>
        ))}
      </div>

      <p className="hint">
        Se añade como instrucción al modelo. Es la forma que de verdad acorta
        las respuestas, porque el modelo escribe corto desde el principio.
      </p>

      <label style={{ marginTop: 14 }}>
        Tope de tokens por respuesta
        <input
          type="number"
          min={0}
          step={50}
          value={tope}
          onChange={(e) => setTope(Number(e.target.value))}
          onBlur={() =>
            tope !== app.maxOutputTokens && patch({ maxOutputTokens: tope })
          }
        />
      </label>
      <p className="hint" style={{ marginTop: 0 }}>
        <strong>0 = sin tope.</strong> Esto no acorta: <em>corta</em>. Al llegar
        al límite la respuesta se detiene donde vaya, aunque sea a mitad de
        frase. Úsalo como red de seguridad (300-500), no como forma de acortar.
      </p>

      {tope > 0 && info && (
        <p className="hint">
          Máximo por respuesta: ≈{" "}
          <strong>${((tope / 1_000_000) * info.outPrice).toFixed(5)} USD</strong>{" "}
          con {info.label}.
        </p>
      )}
    </>
  );
}

/**
 * Historial de conversaciones (F8).
 *
 * Aquí solo se ven NÚMEROS, nunca el contenido: el panel es para administrar
 * el agente, no para leer lo que hablan los clientes.
 */
function HistorialPanel({
  app,
  patch,
}: {
  app: AppRow;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const [dias, setDias] = useState(app.historyDays);
  const [datos, setDatos] = useState<{
    conversaciones: number;
    mensajes: number;
    usuarios: number;
  } | null>(null);
  const [msg, setMsg] = useState("");

  const cargar = useCallback(async () => {
    const r = await fetch(`/api/admin/apps/${app.id}/history`);
    if (r.ok) setDatos(await r.json());
  }, [app.id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const activo = app.historyDays > 0;

  return (
    <>
      <Toggle
        label="Guardar historial"
        hint="Cada usuario recupera sus conversaciones anteriores al volver."
        checked={activo}
        onChange={async (v) => {
          const d = v ? 30 : 0;
          setDias(d);
          await patch({ historyDays: d });
        }}
      />

      {activo && (
        <>
          <label>
            Días que se conserva
            <input
              type="number"
              min={1}
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
              onBlur={() =>
                dias > 0 &&
                dias !== app.historyDays &&
                patch({ historyDays: dias })
              }
            />
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            Pasado ese plazo, las conversaciones se borran solas. Se cuenta
            desde el último mensaje, no desde que empezó.
          </p>
        </>
      )}

      {datos && (
        <div className="hist-cifras">
          <span>
            <strong>{datos.usuarios}</strong> usuarios
          </span>
          <span>
            <strong>{datos.conversaciones}</strong> conversaciones
          </span>
          <span>
            <strong>{datos.mensajes}</strong> mensajes
          </span>
        </div>
      )}

      <p className="hint">
        Aquí solo se ven cifras. El contenido de las conversaciones no se
        muestra en el panel ni aparece en los logs.
      </p>

      {datos && datos.conversaciones > 0 && (
        <button
          className="danger"
          onClick={async () => {
            const ok = await confirmar({
              titulo: `¿Borrar ${datos.conversaciones} conversaciones?`,
              detalle:
                "Se borra el historial de todos los usuarios de este agente. No se puede deshacer.",
              aceptar: "Borrar historial",
              peligro: true,
            });
            if (!ok) return;
            const r = await fetch(`/api/admin/apps/${app.id}/history`, {
              method: "DELETE",
            });
            if (r.ok) {
              const d = await r.json();
              setMsg(`${d.borradas} conversaciones borradas ✓`);
              setTimeout(() => setMsg(""), 2500);
              cargar();
            }
          }}
        >
          Borrar todo el historial
        </button>
      )}

      {msg && <p className="msg">{msg}</p>}
    </>
  );
}

/**
 * Moderación y respaldo de proveedor (F6).
 *
 * Dos cosas distintas que van juntas porque las dos responden a "qué pasa
 * cuando algo sale mal": contenido que no quieres, o el proveedor caído.
 */
function ProteccionPanel({
  app,
  patch,
}: {
  app: AppRow;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const [maxChars, setMaxChars] = useState(app.moderationMaxChars);
  const [lista, setLista] = useState(app.moderationBlocklist);
  const [msg, setMsg] = useState("");

  const tieneOpenAI = app.keys.includes("openai");
  // El respaldo tiene que ser el OTRO proveedor: repetir el mismo no protege
  // de nada, porque si se cae, se cae para los dos.
  const otro: Provider = app.provider === "openai" ? "anthropic" : "openai";
  const respaldoActivo = Boolean(app.fallbackProvider && app.fallbackModel);
  const tieneClaveOtro = app.keys.includes(otro);

  async function guardar(d: Record<string, unknown>, texto: string) {
    await patch(d);
    setMsg(texto);
    setTimeout(() => setMsg(""), 2000);
  }

  return (
    <>
      <h4 className="sub-title">Moderación</h4>

      <label>
        Longitud máxima del mensaje
        <input
          type="number"
          min={0}
          value={maxChars}
          onChange={(e) => setMaxChars(Number(e.target.value))}
          onBlur={() =>
            maxChars !== app.moderationMaxChars &&
            guardar({ moderationMaxChars: maxChars }, "Guardado ✓")
          }
        />
      </label>
      <p className="hint" style={{ marginTop: 0 }}>
        Caracteres. <strong>0</strong> = sin límite. Corta pegotes enormes antes
        de pagar tokens por ellos.
      </p>

      <label style={{ marginTop: 14 }}>
        Términos bloqueados
        <textarea
          rows={4}
          value={lista}
          placeholder={"competidora\notro-tema-vetado"}
          onChange={(e) => setLista(e.target.value)}
          onBlur={() =>
            lista !== app.moderationBlocklist &&
            guardar({ moderationBlocklist: lista }, "Guardado ✓")
          }
        />
      </label>
      <p className="hint" style={{ marginTop: 0 }}>
        Uno por línea. Se buscan como <strong>palabra entera</strong>, en la
        pregunta y en la respuesta: bloquear <code>ano</code> no afecta a
        <code> planos</code>.
      </p>

      <Toggle
        label="Filtro de contenido dañino"
        hint={
          tieneOpenAI
            ? "Usa la API de moderación de OpenAI, que es gratuita."
            : "Necesita una clave de OpenAI guardada (aunque el agente hable con Claude)."
        }
        checked={app.moderation}
        onChange={(v) => patch({ moderation: v })}
      />
      {app.moderation && !tieneOpenAI && (
        <p className="err">
          Activado pero sin clave de OpenAI: ahora mismo no filtra nada.
        </p>
      )}
      {(app.moderation || lista.trim()) && (
        <p className="hint">
          Con filtros de salida activos, la respuesta se muestra completa en vez
          de escribirse poco a poco: no se puede quitar algo que ya salió.
        </p>
      )}

      <h4 className="sub-title">Si el proveedor falla</h4>

      <Toggle
        label={`Responder con ${otro}`}
        hint={
          tieneClaveOtro
            ? "Solo si el principal se cae o agota su cuota, y antes de escribir nada."
            : `Necesitas guardar una clave de ${otro} en la tarjeta de claves.`
        }
        checked={respaldoActivo}
        onChange={(v) =>
          guardar(
            v
              ? {
                  fallbackProvider: otro,
                  fallbackModel: MODEL_CATALOG[otro][0].id,
                }
              : { fallbackProvider: "" },
            v ? "Respaldo activado ✓" : "Respaldo desactivado ✓",
          )
        }
      />

      {respaldoActivo && (
        <>
          <label>
            Modelo de respaldo
            <select
              value={app.fallbackModel}
              onChange={(e) => patch({ fallbackModel: e.target.value })}
            >
              {MODEL_CATALOG[app.fallbackProvider as Provider].map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — ${m.inPrice}/${m.outPrice}
                </option>
              ))}
            </select>
          </label>
          {!tieneClaveOtro && (
            <p className="err">
              No hay clave de {app.fallbackProvider}: el respaldo no va a poder
              entrar.
            </p>
          )}
        </>
      )}

      {msg && <p className="msg">{msg}</p>}
    </>
  );
}

/**
 * Servidores MCP (F5).
 *
 * Al contrario que las herramientas, aquí no se declara nada: se registra una
 * url y el agente pregunta al servidor qué herramientas tiene cada vez que
 * conversa. El botón "Probar" enseña qué llegó, para no tener que adivinar.
 */
function McpPanel({ app, onChange }: { app: AppRow; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [transport, setTransport] = useState("http");
  const [auth, setAuth] = useState("");
  const [requiredScope, setRequiredScope] = useState("");
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);
  /** Resultado de la prueba, por servidor. */
  const [prueba, setPrueba] = useState<
    Record<string, { ok: boolean; error?: string; tools: { name: string; description: string }[] } | "cargando">
  >({});

  async function probar(nombre: string) {
    setPrueba((p) => ({ ...p, [nombre]: "cargando" }));
    const res = await fetch(`/api/admin/apps/${app.id}/mcp/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nombre }),
    });
    const d = res.ok
      ? await res.json()
      : { ok: false, error: await res.text(), tools: [] };
    setPrueba((p) => ({ ...p, [nombre]: d }));
  }

  return (
    <>
      {app.mcpServers.length === 0 && !open && (
        <div className="panel-empty">
          <strong>Sin servidores MCP</strong>
          <span>
            Con MCP no declaras herramienta por herramienta: registras una url y
            el agente pregunta al servidor qué sabe hacer. Si tu app añade una
            herramienta nueva, el agente la ve sola.
          </span>
        </div>
      )}

      {app.mcpServers.length > 0 && (
        <ul className="tool-list">
          {app.mcpServers.map((s) => {
            const r = prueba[s.name];
            return (
              <li key={s.name} className="mcp-item">
                <div>
                  <code>{s.name}</code>
                  <span className="tool-ep">{s.url}</span>
                  <span className="tool-desc">
                    {s.transport.toUpperCase()}
                    {s.hasAuth ? " · con autenticación" : " · sin autenticación"}
                    {s.requiredScope ? ` · 🔒 ${s.requiredScope}` : ""}
                    {s.enabled ? "" : " · desconectado"}
                  </span>

                  {r === "cargando" && <span className="tool-desc">Probando…</span>}
                  {r && r !== "cargando" && (
                    <div className={r.ok ? "mcp-res" : "mcp-res mcp-res-mal"}>
                      {r.ok ? (
                        r.tools.length ? (
                          <>
                            <strong>{r.tools.length} herramientas:</strong>{" "}
                            {r.tools.map((t) => t.name).join(", ")}
                          </>
                        ) : (
                          "Conecta, pero no expone herramientas."
                        )
                      ) : (
                        <>No responde: {r.error}</>
                      )}
                    </div>
                  )}
                </div>

                <div className="mcp-acciones">
                  <button className="ghost" onClick={() => probar(s.name)}>
                    Probar
                  </button>
                  <button
                    className="ghost"
                    onClick={async () => {
                      await fetch(`/api/admin/apps/${app.id}/mcp`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ name: s.name, enabled: !s.enabled }),
                      });
                      onChange();
                    }}
                  >
                    {s.enabled ? "Desconectar" : "Conectar"}
                  </button>
                  <button
                    className="ghost"
                    onClick={async () => {
                      const ok = await confirmar({
                        titulo: `¿Quitar el servidor "${s.name}"?`,
                        detalle:
                          "El agente dejará de tener las herramientas que este servidor le daba.",
                        aceptar: "Quitar servidor",
                        peligro: true,
                      });
                      if (!ok) return;
                      await fetch(
                        `/api/admin/apps/${app.id}/mcp?name=${encodeURIComponent(s.name)}`,
                        { method: "DELETE" },
                      );
                      onChange();
                    }}
                  >
                    Quitar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button className="ghost" onClick={() => setOpen(true)}>
        + Añadir servidor MCP
      </button>

      {open && (
        <Modal
          wide
          title="Nuevo servidor MCP"
          subtitle="Elige uno del catálogo o registra el tuyo. El agente descubrirá solo las herramientas que exponga."
          submitLabel="Guardar servidor"
          submitting={guardando}
          onClose={() => {
            setOpen(false);
            setMsg("");
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg("");
            setGuardando(true);
            const res = await fetch(`/api/admin/apps/${app.id}/mcp`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name, url, transport, auth, requiredScope }),
            });
            setGuardando(false);
            if (res.ok) {
              setName("");
              setUrl("");
              setAuth("");
              setRequiredScope("");
              setOpen(false);
              onChange();
            } else setMsg("Error: " + (await res.text()));
          }}
        >
          <label>
            Catálogo (opcional)
            <select
              defaultValue=""
              onChange={(e) => {
                const item = CATALOGO_MCP.find((c) => c.id === e.target.value);
                if (!item) return;
                setName(item.id);
                setUrl(
                  item.integradoPath
                    ? `${window.location.origin}${item.integradoPath}`
                    : (item.url ?? ""),
                );
                setTransport("http");
                setAuth(item.ejemploAuth ?? "");
                setRequiredScope(item.scopeSugerido ?? "");
              }}
            >
              <option value="">— Configurar a mano —</option>
              {CATALOGO_MCP.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} — {c.descripcion.slice(0, 60)}…
                </option>
              ))}
            </select>
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            Los integrados (Archivos, Excel, Word) viven en este mismo gateway
            y no piden key: solo guarda. Puedes cambiar el permiso sugerido.
          </p>

          <div className="grid2">
            <label>
              Nombre corto
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="tienda"
                required
                autoFocus
              />
            </label>
            <label>
              Transporte
              <select
                value={transport}
                onChange={(e) => setTransport(e.target.value)}
              >
                <option value="http">HTTP (recomendado)</option>
                <option value="sse">SSE (servidores antiguos)</option>
              </select>
            </label>
          </div>
          <p className="hint" style={{ marginTop: 0 }}>
            El nombre solo se usa para identificarlo aquí y como prefijo si dos
            servidores traen una herramienta que se llama igual.
          </p>

          <label>
            URL del servidor MCP
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://miapp.com/mcp"
              required
            />
          </label>

          <label style={{ marginTop: 14 }}>
            Cabecera de autenticación (opcional)
            <input
              value={auth}
              onChange={(e) => setAuth(e.target.value)}
              placeholder="Authorization: Bearer xxxxx"
            />
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            Formato <code>Nombre: valor</code>. Se guarda cifrada y no se vuelve
            a mostrar. Déjalo vacío si el servidor no pide autenticación.
          </p>

          <label style={{ marginTop: 14 }}>
            Permiso requerido (opcional)
            <input
              value={requiredScope}
              onChange={(e) => setRequiredScope(e.target.value)}
              placeholder="products:edit"
            />
          </label>
          <p className="hint" style={{ marginTop: 0 }}>
            Si lo pones, este servidor (y todas sus herramientas) solo existirá
            para los usuarios cuyo servidor mande ese permiso en{" "}
            <code>x-user-scopes</code>. Vacío = para todos.
          </p>

          {msg && <p className="err">{msg}</p>}
        </Modal>
      )}
    </>
  );
}

function SecurityPanel({
  app,
  onChange,
}: {
  app: AppRow;
  onChange: () => void;
}) {
  const [origins, setOrigins] = useState(app.allowedOrigins);
  const [rateLimit, setRateLimit] = useState(app.rateLimitPerMin);
  const [rateUser, setRateUser] = useState(app.rateLimitPerUserMin);
  const [carpeta, setCarpeta] = useState(app.filesDir);
  const [secret, setSecret] = useState("");
  const [msg, setMsg] = useState("");

  async function patch(data: Record<string, unknown>, texto?: string) {
    // El aviso flotante confirma que se guardó aunque el usuario ya haya
    // desplazado la página lejos del campo que tocó.
    const res = await fetch(`/api/admin/apps/${app.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) avisar(texto ?? "Guardado");
    else avisar("No se pudo guardar", "error");
    setMsg(res.ok ? (texto ?? "Guardado ✓") : "Error");
    onChange();
  }

  return (
    <>
      <div className="grid2">
        <label>
          Orígenes permitidos
          <input
            value={origins}
            onChange={(e) => setOrigins(e.target.value)}
            onBlur={() => patch({ allowedOrigins: origins })}
            placeholder="https://miapp.com"
          />
        </label>
        <label>
          Mensajes por minuto: {rateLimit === 0 ? "sin límite" : rateLimit}
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            value={rateLimit}
            onChange={(e) => setRateLimit(parseInt(e.target.value, 10))}
            onMouseUp={() => patch({ rateLimitPerMin: rateLimit })}
            onTouchEnd={() => patch({ rateLimitPerMin: rateLimit })}
          />
        </label>
      </div>

      <label>
        Mensajes por minuto y usuario:{" "}
        {rateUser === 0 ? "sin límite individual" : rateUser}
        <input
          type="range"
          min={0}
          max={60}
          step={1}
          value={rateUser}
          onChange={(e) => setRateUser(parseInt(e.target.value, 10))}
          onMouseUp={() => patch({ rateLimitPerUserMin: rateUser })}
          onTouchEnd={() => patch({ rateLimitPerUserMin: rateUser })}
        />
      </label>
      <p className="hint" style={{ marginTop: 0 }}>
        Evita que una sola persona se coma el cupo de todas. Solo aplica si tu
        app manda <code>x-user-key</code>.
      </p>

      <label style={{ marginTop: 8 }}>
        Carpeta de archivos de este agente
        <input
          value={carpeta}
          onChange={(e) => setCarpeta(e.target.value)}
          onBlur={() => patch({ filesDir: carpeta }, "Carpeta guardada ✓")}
          placeholder="C:\Users\tu-usuario\Desktop\archivos-agente"
        />
      </label>
      <p className="hint" style={{ marginTop: 0 }}>
        Dónde crea carpetas y archivos este agente (MCP de archivos, Excel y
        Word). Ruta absoluta <strong>en la máquina donde corre el gateway</strong>.
        Si lo dejas vacío usa una carpeta propia, separada de la de los demás
        agentes.
      </p>

      <div className="key-head" style={{ marginTop: 8 }}>
        <strong>Secreto para herramientas</strong>
        <span className={app.hasToolSecret ? "pill ok" : "pill warn"}>
          {app.hasToolSecret ? "configurado ✓" : "sin configurar"}
        </span>
      </div>
      <div className="key-row">
        <input
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder="tool_..."
        />
        <button
          type="button"
          className="ghost"
          onClick={() => {
            const b = new Uint8Array(24);
            crypto.getRandomValues(b);
            setSecret(
              "tool_" +
                Array.from(b)
                  .map((x) => x.toString(16).padStart(2, "0"))
                  .join(""),
            );
          }}
        >
          Generar
        </button>
        <button
          disabled={!secret.trim()}
          onClick={() => {
            patch({ toolSecret: secret }, "Secreto guardado ✓");
            setSecret("");
          }}
        >
          Guardar
        </button>
      </div>
      <p className="hint">
        Se envía en la cabecera <code>x-tool-secret</code> al llamar a tus
        herramientas.
      </p>
      {msg && <span className="msg">{msg}</span>}
    </>
  );
}
