"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaraAgente } from "./CaraAgente";
import { MODEL_CATALOG, findModel } from "@/lib/models";
import type { AppRow, Provider } from "./types";
import { confirmar } from "./Avisos";

/* ==========================================================================
   Modelo de nodos

   Se sigue el lenguaje visual de los editores de flujo tipo n8n:
   - Los pasos del recorrido principal son cajas compactas con el icono
     grande y la etiqueta DEBAJO.
   - Lo que el agente "tiene enchufado" (modelo, herramientas, reglas,
     capacidades) cuelga como círculos unidos con línea discontinua.
   ========================================================================== */

type NodoTipo =
  | "entrada"
  | "evento"
  | "agente"
  | "salida"
  | "sugerencia"
  | "modelo"
  | "tool"
  | "rule"
  | "capImg"
  | "capVoz"
  | "mcp"
  /** Grupo: un "+" por categoría, para que no cuelgue todo del mismo punto. */
  | "hub";

type Forma = "caja" | "circulo" | "hub";

type Nodo = {
  id: string;
  tipo: NodoTipo;
  x: number;
  y: number;
  titulo: string;
  sub?: string;
  activo: boolean;
  forma: Forma;
};

type Arista = {
  de: string;
  a: string;
  activa: boolean;
  /** "principal" va de lado a lado; "sub" cuelga hacia abajo, discontinua. */
  tipo: "principal" | "sub";
  etiqueta?: string;
};

const CAJA = 78; // lado de los nodos principales
const CIRCULO = 62; // diámetro de los nodos colgantes
const HUB = 34; // "+" de cada categoría

const esCirculo = (t: NodoTipo) =>
  t === "modelo" ||
  t === "tool" ||
  t === "rule" ||
  t === "capImg" ||
  t === "capVoz" ||
  t === "mcp";

/**
 * Los cuatro grupos. Cada categoría tiene su propio "+" para que se vea de
 * dónde sale cada cosa, en vez de colgar todo del mismo punto del agente.
 */
const HUBS = {
  "hub:modelo": { padre: "agente", titulo: "Modelo" },
  "hub:caps": { padre: "agente", titulo: "Capacidades" },
  "hub:tools": { padre: "agente", titulo: "Herramientas" },
  "hub:mcp": { padre: "agente", titulo: "MCP" },
  "hub:rules": { padre: "evento", titulo: "Reglas" },
} as const;

/** Reparto inicial: recorrido principal arriba, grupos y accesorios debajo. */
function layoutPorDefecto(app: AppRow): Record<string, { x: number; y: number }> {
  const pos: Record<string, { x: number; y: number }> = {
    entrada: { x: 60, y: 90 },
    evento: { x: 60, y: 250 },
    agente: { x: 340, y: 150 },
    salida: { x: 640, y: 90 },
    sugerencia: { x: 640, y: 250 },
    // un "+" por categoría, centrado sobre lo que cuelga de él
    "hub:modelo": { x: 210, y: 340 },
    "hub:caps": { x: 362, y: 340 },
    "hub:tools": { x: 560, y: 340 },
    "hub:mcp": { x: 780, y: 340 },
    "hub:rules": { x: 82, y: 370 },
    // accesorios
    modelo: { x: 196, y: 440 },
    capImg: { x: 290, y: 440 },
    capVoz: { x: 420, y: 440 },
  };
  app.tools.forEach((t, i) => {
    pos[`tool:${t.name}`] = { x: 546 + i * 140, y: 440 };
  });
  app.mcpServers.forEach((s, i) => {
    pos[`mcp:${s.name}`] = { x: 766 + i * 140, y: 440 };
  });
  app.rules.forEach((r, i) => {
    pos[`rule:${r.eventType}`] = { x: 68 + i * 140, y: 480 };
  });
  return pos;
}

function construirNodos(
  app: AppRow,
  pos: Record<string, { x: number; y: number }>,
): { nodos: Nodo[]; aristas: Arista[] } {
  const def = layoutPorDefecto(app);
  const p = (id: string) => pos[id] ?? def[id] ?? { x: 60, y: 60 };
  const n = (
    id: string,
    tipo: NodoTipo,
    titulo: string,
    activo: boolean,
    sub?: string,
  ): Nodo => ({
    id,
    tipo,
    ...p(id),
    titulo,
    sub,
    activo,
    forma: tipo === "hub" ? "hub" : esCirculo(tipo) ? "circulo" : "caja",
  });

  const modelo = findModel(app.provider, app.model);
  const conClave = app.keys.includes(app.provider);
  const hayTools = app.tools.some((t) => t.enabled);
  const hayMcp = app.mcpServers.some((s) => s.enabled);
  const hayCaps = app.allowImages || app.allowVoice;

  const nodos: Nodo[] = [
    n("entrada", "entrada", "Mensaje del usuario", true, "Widget"),
    n("evento", "evento", "Evento de tu app", app.proactive, "POST /api/events"),
    n("agente", "agente", app.name, conClave, "Agente IA"),
    n("salida", "salida", "Respuesta", true, "Streaming"),
    n("sugerencia", "sugerencia", "Sugerencia", app.proactive, "Proactiva"),
    // un grupo por categoría
    n("hub:modelo", "hub", HUBS["hub:modelo"].titulo, conClave),
    n("hub:caps", "hub", HUBS["hub:caps"].titulo, hayCaps),
    n("hub:tools", "hub", HUBS["hub:tools"].titulo, hayTools),
    n("hub:mcp", "hub", HUBS["hub:mcp"].titulo, hayMcp),
    n("hub:rules", "hub", HUBS["hub:rules"].titulo, app.proactive),
    // accesorios
    n("modelo", "modelo", modelo?.label ?? app.model, conClave, app.provider),
    n("capImg", "capImg", "Imágenes", app.allowImages),
    n("capVoz", "capVoz", "Voz", app.allowVoice),
    ...app.tools.map((t) => n(`tool:${t.name}`, "tool", t.name, t.enabled)),
    ...app.mcpServers.map((s) =>
      n(`mcp:${s.name}`, "mcp", s.name, s.enabled, "servidor MCP"),
    ),
    ...app.rules.map((r) => n(`rule:${r.eventType}`, "rule", r.eventType, app.proactive)),
  ];

  const aristas: Arista[] = [
    { de: "entrada", a: "agente", activa: true, tipo: "principal" },
    { de: "evento", a: "agente", activa: app.proactive, tipo: "principal" },
    { de: "agente", a: "salida", activa: true, tipo: "principal" },
    { de: "agente", a: "sugerencia", activa: app.proactive, tipo: "principal" },

    // del agente (o del evento) baja UN cable por categoría hasta su "+"
    { de: "agente", a: "hub:modelo", activa: conClave, tipo: "sub" },
    { de: "agente", a: "hub:caps", activa: hayCaps, tipo: "sub" },
    { de: "agente", a: "hub:tools", activa: hayTools, tipo: "sub" },
    { de: "agente", a: "hub:mcp", activa: hayMcp, tipo: "sub" },
    { de: "evento", a: "hub:rules", activa: app.proactive, tipo: "sub" },

    // y de cada "+" cuelga solo lo suyo
    { de: "hub:modelo", a: "modelo", activa: conClave, tipo: "sub" },
    { de: "hub:caps", a: "capImg", activa: app.allowImages, tipo: "sub" },
    { de: "hub:caps", a: "capVoz", activa: app.allowVoice, tipo: "sub" },
    ...app.tools.map((t) => ({
      de: "hub:tools",
      a: `tool:${t.name}`,
      activa: t.enabled,
      tipo: "sub" as const,
    })),
    ...app.mcpServers.map((s) => ({
      de: "hub:mcp",
      a: `mcp:${s.name}`,
      activa: s.enabled,
      tipo: "sub" as const,
    })),
    ...app.rules.map((r) => ({
      de: "hub:rules",
      a: `rule:${r.eventType}`,
      activa: app.proactive,
      tipo: "sub" as const,
    })),
  ];

  return { nodos, aristas };
}

/** Dimensiones de un nodo según su forma. */
const dim = (n: Nodo) =>
  n.forma === "hub"
    ? { w: HUB, h: HUB }
    : n.forma === "circulo"
      ? { w: CIRCULO, h: CIRCULO }
      : { w: CAJA, h: CAJA };

/* ==========================================================================
   Lienzo
   ========================================================================== */

export function WorkflowCanvas({
  app,
  onClose,
  onChange,
}: {
  app: AppRow;
  onClose: () => void;
  onChange: () => void;
}) {
  const [pos, setPos] = useState<Record<string, { x: number; y: number }>>(() => {
    try {
      return app.flowLayout ? JSON.parse(app.flowLayout) : layoutPorDefecto(app);
    } catch {
      return layoutPorDefecto(app);
    }
  });
  const [sel, setSel] = useState<string | null>("agente");
  const [arrastra, setArrastra] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  /** Cable que se está tendiendo: nodo de origen y punto actual del cursor. */
  const [cable, setCable] = useState<{
    de: string;
    x: number;
    y: number;
    sobre: string | null;
  } | null>(null);
  /** Formulario de creación abierto desde el lienzo. */
  const [crear, setCrear] = useState<"tool" | "rule" | null>(null);
  const lienzoRef = useRef<HTMLDivElement>(null);
  const planoRef = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  /** Para no confundir "mover el nodo" con "hacer clic en el nodo". */
  const movio = useRef(false);
  const guardarTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { nodos, aristas } = construirNodos(app, pos);
  const nodoSel = nodos.find((n) => n.id === sel) ?? null;

  /**
   * El plano se ajusta a lo que realmente hay (contando las etiquetas, que
   * sobresalen del nodo). Con un tamaño fijo aparecían barras de scroll aunque
   * el flujo fuera pequeño.
   */
  const medida = nodos.reduce(
    (acc, n) => {
      const d = dim(n);
      const hub = n.forma === "hub";
      // etiqueta: al lado en los grupos, arriba y centrada en el resto
      const der = hub ? n.x + d.w + 130 : Math.max(n.x + d.w, n.x + d.w / 2 + 70);
      return {
        der: Math.max(acc.der, der),
        aba: Math.max(acc.aba, n.y + d.h),
      };
    },
    { der: 0, aba: 0 },
  );
  const ancho = Math.max(620, Math.round(medida.der + 60));
  const alto = Math.max(420, Math.round(medida.aba + 60));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previo;
    };
  }, [onClose]);

  /** Guarda las posiciones con retardo, para no escribir en cada píxel. */
  const guardarPos = useCallback(
    (nuevo: Record<string, { x: number; y: number }>) => {
      if (guardarTimer.current) clearTimeout(guardarTimer.current);
      guardarTimer.current = setTimeout(() => {
        fetch(`/api/admin/apps/${app.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ flowLayout: JSON.stringify(nuevo) }),
        }).catch(() => {});
      }, 600);
    },
    [app.id],
  );

  /**
   * Punto del ratón en coordenadas del plano. Se mide contra el propio plano
   * (no contra el contenedor) porque va centrado y escalado: así el cálculo
   * sale bien con cualquier zoom y con o sin scroll.
   */
  function punto(e: React.PointerEvent) {
    const r = planoRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
  }

  /* --- arrastre libre --- */
  function alPresionar(e: React.PointerEvent, id: string) {
    e.stopPropagation();
    const n = nodos.find((x) => x.id === id);
    if (!n) return;
    const p = punto(e);
    offset.current = { x: p.x - n.x, y: p.y - n.y };
    movio.current = false;
    setArrastra(id);
    setSel(id);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }

  function alMover(e: React.PointerEvent) {
    if (!cable && !arrastra) return;
    const { x: px, y: py } = punto(e);

    // Tendiendo un cable: sigue al cursor y resalta el destino válido.
    if (cable) {
      const destino = nodos.find((n) => {
        const d = dim(n);
        return px >= n.x && px <= n.x + d.w && py >= n.y && py <= n.y + d.h;
      });
      setCable({
        ...cable,
        x: px,
        y: py,
        sobre:
          destino && puedeConectar(cable.de, destino.id) ? destino.id : null,
      });
      return;
    }

    if (!arrastra) return;
    movio.current = true;
    setPos((p) => ({
      ...p,
      [arrastra]: {
        x: Math.max(0, px - offset.current.x),
        y: Math.max(0, py - offset.current.y),
      },
    }));
  }

  function alSoltar() {
    if (cable) {
      if (cable.sobre) alternarConexion(cable.de, cable.sobre, true);
      setCable(null);
      return;
    }
    if (!arrastra) return;
    setArrastra(null);
    guardarPos(pos);
  }

  /** Zoom con la rueda del ratón, centrado en el puntero. */
  function alRodar(e: React.WheelEvent) {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    setZoom((z) =>
      Math.min(1.8, Math.max(0.4, z - Math.sign(e.deltaY) * 0.08)),
    );
  }

  async function patch(data: Record<string, unknown>) {
    await fetch(`/api/admin/apps/${app.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    onChange();
  }

  function reorganizar() {
    const nuevo = layoutPorDefecto(app);
    setPos(nuevo);
    guardarPos(nuevo);
  }

  /* --- conectar y desconectar arrastrando --- */

  /**
   * Qué conexiones tienen sentido. El flujo principal (mensaje → agente →
   * respuesta) es fijo; cada "+" solo acepta piezas de su propia categoría.
   */
  function puedeConectar(de: string, a: string): boolean {
    if (de === a) return false;
    if (de === "hub:caps") return a === "capImg" || a === "capVoz";
    if (de === "hub:tools") return a.startsWith("tool:");
    if (de === "hub:mcp") return a.startsWith("mcp:");
    if (de === "hub:rules") return a.startsWith("rule:") || a === "sugerencia";
    return false;
  }

  /** Aplica (o deshace) la conexión entre dos nodos. */
  async function alternarConexion(de: string, a: string, conectar: boolean) {
    if (a === "capImg") return patch({ allowImages: conectar });
    if (a === "capVoz") return patch({ allowVoice: conectar });
    if (a === "sugerencia" || a.startsWith("rule:"))
      return patch({ proactive: conectar });
    if (a.startsWith("tool:")) {
      await fetch(`/api/admin/apps/${app.id}/tools`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: a.slice(5), enabled: conectar }),
      });
      onChange();
    }
    if (a.startsWith("mcp:")) {
      await fetch(`/api/admin/apps/${app.id}/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: a.slice(4), enabled: conectar }),
      });
      onChange();
    }
  }

  function empezarCable(e: React.PointerEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    const p = punto(e);
    setCable({ de: id, x: p.x, y: p.y, sobre: null });
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }

  /** Traza el cable entre dos nodos según el tipo de conexión. */
  function trazo(a: Arista) {
    const d = nodos.find((n) => n.id === a.de);
    const h = nodos.find((n) => n.id === a.a);
    if (!d || !h) return null;
    const dd = dim(d);
    const dh = dim(h);

    if (a.tipo === "principal") {
      // De lado derecho a lado izquierdo, con curva horizontal.
      const x1 = d.x + dd.w;
      const y1 = d.y + dd.h / 2;
      const x2 = h.x;
      const y2 = h.y + dh.h / 2;
      const cp = Math.max(45, Math.abs(x2 - x1) / 2);
      return {
        d: `M ${x1} ${y1} C ${x1 + cp} ${y1}, ${x2 - cp} ${y2}, ${x2} ${y2}`,
        mx: (x1 + x2) / 2,
        my: (y1 + y2) / 2 - 8,
      };
    }

    // "sub": sale por abajo y entra por arriba, curva vertical.
    const x1 = d.x + dd.w / 2;
    const y1 = d.y + dd.h;
    const x2 = h.x + dh.w / 2;
    const y2 = h.y;
    const cp = Math.max(40, Math.abs(y2 - y1) / 2);
    return {
      d: `M ${x1} ${y1} C ${x1} ${y1 + cp}, ${x2} ${y2 - cp}, ${x2} ${y2}`,
      mx: (x1 + x2) / 2,
      my: (y1 + y2) / 2,
    };
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="wf-backdrop">
      <div className="wf">
        {/* ---------- barra superior ---------- */}
        <div className="wf-bar">
          <div className="wf-bar-left">
            <strong>{app.name}</strong>
            <span className="wf-bar-sub">flujo del agente</span>
          </div>
          <div className="wf-bar-actions">
            <button className="ghost" onClick={reorganizar}>
              Reorganizar
            </button>
            <span className="wf-zoom">
              <button className="ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}>
                −
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button className="ghost" onClick={() => setZoom((z) => Math.min(1.5, z + 0.1))}>
                +
              </button>
            </span>
            <button className="ghost" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>

        <div className="wf-main">
          {/* ---------- lienzo ---------- */}
          <div
            className="wf-canvas"
            ref={lienzoRef}
            onPointerMove={alMover}
            onPointerUp={alSoltar}
            onPointerLeave={alSoltar}
            onWheel={alRodar}
            onClick={() => setSel(null)}
          >
            {/* La caja exterior crece con el zoom para que las barras de
                scroll aparezcan solo cuando de verdad hace falta; el margen
                automático centra el flujo cuando cabe entero. */}
            <div
              className="wf-lienzo-caja"
              style={{ width: ancho * zoom, height: alto * zoom }}
            >
            <div
              className="wf-plano"
              ref={planoRef}
              style={{
                width: ancho,
                height: alto,
                transform: `scale(${zoom})`,
                transformOrigin: "0 0",
              }}
            >
              {/* cables */}
              <svg className="wf-cables">
                {aristas.map((a, i) => {
                  const t = trazo(a);
                  if (!t) return null;
                  return (
                    <g key={i}>
                      <path
                        d={t.d}
                        className={`wf-cable ${a.activa ? "" : "off"} ${a.tipo === "sub" ? "sub" : ""}`}
                        style={{ stroke: a.activa ? app.accentColor : "#555a72" }}
                      />
                      {a.etiqueta && (
                        <text x={t.mx} y={t.my} className="wf-cable-label">
                          {a.etiqueta}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* cable que se está tendiendo */}
                {cable &&
                  (() => {
                    const d = nodos.find((n) => n.id === cable.de);
                    if (!d) return null;
                    const dd = dim(d);
                    const x1 = d.x + dd.w / 2;
                    const y1 = d.y + dd.h;
                    return (
                      <path
                        d={`M ${x1} ${y1} C ${x1} ${y1 + 50}, ${cable.x} ${cable.y - 50}, ${cable.x} ${cable.y}`}
                        className={`wf-cable wf-cable-nuevo ${cable.sobre ? "valido" : ""}`}
                        style={{
                          stroke: cable.sobre ? app.accentColor : "#7d83a0",
                        }}
                      />
                    );
                  })()}
              </svg>

              {/* nodos */}
              {nodos.map((n) => {
                const d = dim(n);
                const seleccionado = sel === n.id;
                const esHub = n.forma === "hub";
                // Solo los grupos que admiten piezas nuevas dejan tender cable.
                const conectable =
                  n.id === "hub:caps" ||
                  n.id === "hub:tools" ||
                  n.id === "hub:mcp" ||
                  n.id === "hub:rules";
                return (
                  <div
                    key={n.id}
                    className={[
                      "wf-nodo",
                      esHub ? "wf-hub" : n.forma === "circulo" ? "wf-circulo" : "wf-caja",
                      n.activo ? "" : "wf-off",
                      seleccionado ? "wf-sel" : "",
                      arrastra === n.id ? "wf-drag" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    style={{ left: n.x, top: n.y, width: d.w, height: d.h }}
                    onPointerDown={(e) => alPresionar(e, n.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSel(n.id);
                      // El "+" de herramientas y reglas abre el alta directa,
                      // salvo que se estuviera moviendo el nodo de sitio.
                      if (movio.current) return;
                      if (n.id === "hub:tools") setCrear("tool");
                      if (n.id === "hub:rules") setCrear("rule");
                    }}
                  >
                    <div
                      className="wf-cara"
                      style={seleccionado ? { borderColor: app.accentColor } : undefined}
                    >
                      {n.tipo === "agente" ? (
                        <CaraAgente persona={app.persona} size={44} accent={app.accentColor} />
                      ) : esHub ? (
                        <span className="wf-hub-mas">+</span>
                      ) : (
                        <span className="wf-ico">{ICONO[n.tipo]}</span>
                      )}

                      {/* conectores estilo rombo */}
                      {n.forma === "caja" && (
                        <>
                          <span className="wf-puerto wf-puerto-in" />
                          <span className="wf-puerto wf-puerto-out" />
                        </>
                      )}
                      {(n.forma === "circulo" || esHub) && (
                        <span
                          className={`wf-puerto wf-puerto-top ${
                            cable?.sobre === n.id ? "wf-puerto-listo" : ""
                          }`}
                        />
                      )}

                      {/* puerto inferior: de aquí se tienden cables nuevos */}
                      {conectable && (
                        <span
                          className="wf-puerto wf-puerto-bot wf-puerto-activo"
                          title="Arrastra desde aquí para conectar"
                          onPointerDown={(e) => empezarCable(e, n.id)}
                        />
                      )}
                    </div>

                    {/* En los grupos la etiqueta va al lado (el cable entra por
                        arriba y sale por abajo); en el resto, ARRIBA, para no
                        tapar los cables que bajan hacia los accesorios. */}
                    <div className={esHub ? "wf-etiqueta wf-etiqueta-lado" : "wf-etiqueta"}>
                      <span className="wf-etiqueta-nombre">{n.titulo}</span>
                      {n.sub && <span className="wf-etiqueta-sub">{n.sub}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            </div>
          </div>

          {/* ---------- inspector ---------- */}
          <aside className="wf-insp">
            {nodoSel ? (
              <Inspector
                app={app}
                nodo={nodoSel}
                patch={patch}
                onChange={onChange}
                onDeselect={() => setSel(null)}
                onCrear={setCrear}
              />
            ) : (
              <div className="wf-insp-vacio">
                <p className="hint" style={{ marginTop: 0 }}>
                  Arrastra los nodos para acomodarlos. Haz clic en uno para
                  configurarlo.
                </p>
                <p className="hint">
                  Los cables discontinuos son piezas desconectadas: el agente no
                  las usa.
                </p>
              </div>
            )}
          </aside>
        </div>

        {crear && (
          <CrearNodo
            app={app}
            tipo={crear}
            onClose={() => setCrear(null)}
            onCreado={() => {
              setCrear(null);
              onChange();
            }}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ==========================================================================
   Alta rápida de herramienta o regla desde el lienzo
   ========================================================================== */

const SCHEMA_EJEMPLO = `{
  "type": "object",
  "properties": {
    "id": { "type": "string", "description": "Identificador" }
  },
  "required": ["id"]
}`;

function CrearNodo({
  app,
  tipo,
  onClose,
  onCreado,
}: {
  app: AppRow;
  tipo: "tool" | "rule";
  onClose: () => void;
  onCreado: () => void;
}) {
  const [a, setA] = useState(""); // nombre / tipo de evento
  const [b, setB] = useState(""); // descripción / instrucción
  const [c, setC] = useState(""); // endpoint (solo herramientas)
  const [schema, setSchema] = useState(SCHEMA_EJEMPLO);
  const [err, setErr] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setGuardando(true);
    const url =
      tipo === "tool"
        ? `/api/admin/apps/${app.id}/tools`
        : `/api/admin/apps/${app.id}/rules`;
    const body =
      tipo === "tool"
        ? { name: a, description: b, endpoint: c, schema }
        : { eventType: a, instruction: b };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setGuardando(false);
    if (res.ok) onCreado();
    else setErr(await res.text());
  }

  return (
    <div className="wf-crear-fondo" onClick={onClose}>
      <form
        className="wf-crear"
        onClick={(e) => e.stopPropagation()}
        onSubmit={enviar}
      >
        <h4>{tipo === "tool" ? "Nueva herramienta" : "Nueva regla"}</h4>

        <label>
          {tipo === "tool" ? "Nombre" : "Tipo de evento"}
          <input
            value={a}
            onChange={(e) => setA(e.target.value)}
            placeholder={tipo === "tool" ? "consultar_pedido" : "carrito_abandonado"}
            required
            autoFocus
          />
        </label>

        {tipo === "tool" && (
          <label>
            Endpoint
            <input
              value={c}
              onChange={(e) => setC(e.target.value)}
              placeholder="https://miapp.com/api/tools/pedido"
              required
            />
          </label>
        )}

        <label>
          {tipo === "tool" ? "Cuándo usarla" : "Qué debe evaluar"}
          <textarea
            rows={3}
            value={b}
            onChange={(e) => setB(e.target.value)}
            required
          />
        </label>

        {tipo === "tool" && (
          <label>
            Parámetros (JSON Schema)
            <textarea
              rows={6}
              value={schema}
              onChange={(e) => setSchema(e.target.value)}
              spellCheck={false}
              style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}
            />
          </label>
        )}

        {err && <p className="err">{err}</p>}

        <div className="row-actions">
          <button type="submit" disabled={guardando}>
            {guardando ? "Creando…" : "Crear"}
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}

const ICONO: Record<NodoTipo, string> = {
  hub: "+",
  mcp: "🔌",
  modelo: "✨",
  entrada: "💬",
  evento: "⚡",
  agente: "🤖",
  salida: "✍️",
  sugerencia: "✦",
  tool: "🔧",
  rule: "📋",
  capImg: "🖼️",
  capVoz: "🎤",
};

/* ==========================================================================
   Panel lateral de configuración
   ========================================================================== */

function Inspector({
  app,
  nodo,
  patch,
  onChange,
  onDeselect,
  onCrear,
}: {
  app: AppRow;
  nodo: Nodo;
  patch: (d: Record<string, unknown>) => Promise<void>;
  onChange: () => void;
  onDeselect: () => void;
  onCrear: (t: "tool" | "rule") => void;
}) {
  // El nodo del modelo edita lo mismo que el del agente: van de la mano.
  if (nodo.tipo === "agente" || nodo.tipo === "modelo" || nodo.id === "hub:modelo")
    return <InspAgente app={app} patch={patch} />;

  /* --- los "+" de cada categoría --- */

  if (nodo.id === "hub:caps") {
    return (
      <InspBase titulo="Capacidades" icono="🎛️">
        <p className="hint" style={{ marginTop: 0 }}>
          Lo que el usuario puede hacer además de escribir. Se enchufan y
          desenchufan sin perder nada.
        </p>
        <button
          className={app.allowImages ? "danger" : ""}
          onClick={() => patch({ allowImages: !app.allowImages })}
        >
          {app.allowImages ? "Desconectar imágenes" : "Conectar imágenes"}
        </button>
        <button
          className={app.allowVoice ? "danger" : ""}
          onClick={() => patch({ allowVoice: !app.allowVoice })}
        >
          {app.allowVoice ? "Desconectar voz" : "Conectar voz"}
        </button>
      </InspBase>
    );
  }

  if (nodo.id === "hub:tools") {
    return (
      <InspBase titulo="Herramientas" icono="🔧">
        <p className="hint" style={{ marginTop: 0 }}>
          Endpoints de tu app que el agente puede llamar solo cuando los
          necesita.
        </p>
        <p className="hint">
          Conectadas:{" "}
          <strong>{app.tools.filter((t) => t.enabled).length}</strong> de{" "}
          {app.tools.length}
        </p>
        <button onClick={() => onCrear("tool")}>+ Añadir herramienta</button>
      </InspBase>
    );
  }

  if (nodo.id === "hub:mcp") {
    return (
      <InspBase titulo="Servidores MCP" icono="🔌">
        <p className="hint" style={{ marginTop: 0 }}>
          Aquí no declaras herramientas: registras una url y el agente pregunta
          al servidor qué sabe hacer, cada vez que conversa.
        </p>
        <p className="hint">
          Conectados:{" "}
          <strong>{app.mcpServers.filter((s) => s.enabled).length}</strong> de{" "}
          {app.mcpServers.length}
        </p>
        <p className="hint">
          Se dan de alta desde la tarjeta <strong>Servidores MCP</strong> del
          panel, donde además puedes probar la conexión.
        </p>
      </InspBase>
    );
  }

  if (nodo.tipo === "mcp") {
    return (
      <InspMcp app={app} nodo={nodo} onChange={onChange} onDeselect={onDeselect} />
    );
  }

  if (nodo.id === "hub:rules") {
    return (
      <InspBase titulo="Reglas" icono="📋">
        <p className="hint" style={{ marginTop: 0 }}>
          Qué eventos de tu app merecen una sugerencia y qué debe mirar el
          agente en cada uno.
        </p>
        <p className="hint">
          Reglas: <strong>{app.rules.length}</strong>
        </p>
        <button onClick={() => onCrear("rule")}>+ Añadir regla</button>
      </InspBase>
    );
  }

  if (nodo.tipo === "capImg" || nodo.tipo === "capVoz") {
    const esImg = nodo.tipo === "capImg";
    const activo = esImg ? app.allowImages : app.allowVoice;
    return (
      <InspBase titulo={nodo.titulo} icono={ICONO[nodo.tipo]}>
        <p className="hint" style={{ marginTop: 0 }}>
          {esImg
            ? "Permite al usuario enviar fotos. Requiere un modelo con visión."
            : "Añade un botón de micrófono para dictar en vez de escribir."}
        </p>
        <button
          className={activo ? "danger" : ""}
          onClick={() => patch(esImg ? { allowImages: !activo } : { allowVoice: !activo })}
        >
          {activo ? "Desconectar" : "Conectar"}
        </button>
      </InspBase>
    );
  }

  if (nodo.tipo === "evento" || nodo.tipo === "sugerencia") {
    return (
      <InspBase titulo="Proactividad" icono="⚡">
        <p className="hint" style={{ marginTop: 0 }}>
          Cuando tu app reporta un evento, el agente decide si amerita
          recomendar algo. Sin esto, los eventos se registran pero no generan
          nada.
        </p>
        <p className="hint">
          Espera mínima: <strong>{app.proactiveCooldownSec}s</strong> · Reglas:{" "}
          <strong>{app.rules.length}</strong>
        </p>
        <button
          className={app.proactive ? "danger" : ""}
          onClick={() => patch({ proactive: !app.proactive })}
        >
          {app.proactive ? "Desconectar" : "Conectar"}
        </button>
      </InspBase>
    );
  }

  if (nodo.tipo === "tool") {
    const t = app.tools.find((x) => `tool:${x.name}` === nodo.id);
    return (
      <InspBase titulo={nodo.titulo} icono="🔧">
        <p className="hint" style={{ marginTop: 0 }}>{t?.description}</p>
        <div className="wf-campo">
          <span>Endpoint</span>
          <code>{t?.endpoint}</code>
        </div>
        <details className="token">
          <summary>Parámetros</summary>
          <code>{t?.schema}</code>
        </details>

        <button
          className={t?.enabled ? "danger" : ""}
          onClick={async () => {
            await fetch(`/api/admin/apps/${app.id}/tools`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: nodo.titulo, enabled: !t?.enabled }),
            });
            onChange();
          }}
        >
          {t?.enabled ? "Desconectar" : "Conectar"}
        </button>
        <p className="hint" style={{ marginTop: 0 }}>
          Desconectada sigue guardada, pero el agente no la ve.
        </p>

        <button
          className="danger"
          onClick={async () => {
            const ok = await confirmar({
              titulo: `¿Quitar la herramienta "${nodo.titulo}"?`,
              detalle:
                "El agente dejará de poder usarla. Si solo quieres apagarla un rato, desconéctala en vez de quitarla.",
              aceptar: "Quitar herramienta",
              peligro: true,
            });
            if (!ok) return;
            await fetch(
              `/api/admin/apps/${app.id}/tools?name=${encodeURIComponent(nodo.titulo)}`,
              { method: "DELETE" },
            );
            onDeselect();
            onChange();
          }}
        >
          Quitar herramienta
        </button>
      </InspBase>
    );
  }

  if (nodo.tipo === "rule") {
    const r = app.rules.find((x) => `rule:${x.eventType}` === nodo.id);
    return (
      <InspBase titulo={nodo.titulo} icono="📋">
        <p className="hint" style={{ marginTop: 0 }}>{r?.instruction}</p>
        <button
          className="danger"
          onClick={async () => {
            const ok = await confirmar({
              titulo: `¿Quitar la regla "${nodo.titulo}"?`,
              detalle: "El agente dejará de reaccionar a ese evento.",
              aceptar: "Quitar regla",
              peligro: true,
            });
            if (!ok) return;
            await fetch(
              `/api/admin/apps/${app.id}/rules?eventType=${encodeURIComponent(nodo.titulo)}`,
              { method: "DELETE" },
            );
            onDeselect();
            onChange();
          }}
        >
          Quitar regla
        </button>
      </InspBase>
    );
  }

  // entrada / salida: informativos
  return (
    <InspBase titulo={nodo.titulo} icono={ICONO[nodo.tipo]}>
      <p className="hint" style={{ marginTop: 0 }}>
        {nodo.tipo === "entrada"
          ? "Lo que escribe el usuario en el widget. Siempre activo."
          : "La respuesta que se devuelve, palabra por palabra. Siempre activa."}
      </p>
    </InspBase>
  );
}

/** Nodo de un servidor MCP: ver qué expone, conectarlo o quitarlo. */
function InspMcp({
  app,
  nodo,
  onChange,
  onDeselect,
}: {
  app: AppRow;
  nodo: Nodo;
  onChange: () => void;
  onDeselect: () => void;
}) {
  const s = app.mcpServers.find((x) => `mcp:${x.name}` === nodo.id);
  const [estado, setEstado] = useState<
    | null
    | "cargando"
    | { ok: boolean; error?: string; tools: { name: string; description: string }[] }
  >(null);

  if (!s) return null;

  return (
    <InspBase titulo={s.name} icono="🔌">
      <div className="wf-campo">
        <span>URL</span>
        <code>{s.url}</code>
      </div>
      <p className="hint" style={{ marginTop: 0 }}>
        {s.transport.toUpperCase()}
        {s.hasAuth ? " · con autenticación" : " · sin autenticación"}
      </p>

      <button
        onClick={async () => {
          setEstado("cargando");
          const res = await fetch(`/api/admin/apps/${app.id}/mcp/test`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: s.name }),
          });
          setEstado(
            res.ok
              ? await res.json()
              : { ok: false, error: await res.text(), tools: [] },
          );
        }}
      >
        {estado === "cargando" ? "Probando…" : "Ver qué expone"}
      </button>

      {estado && estado !== "cargando" && (
        <div className={estado.ok ? "mcp-res" : "mcp-res mcp-res-mal"}>
          {estado.ok ? (
            estado.tools.length ? (
              <>
                <strong>{estado.tools.length} herramientas:</strong>{" "}
                {estado.tools.map((t) => t.name).join(", ")}
              </>
            ) : (
              "Conecta, pero no expone herramientas."
            )
          ) : (
            <>No responde: {estado.error}</>
          )}
        </div>
      )}

      <button
        className={s.enabled ? "danger" : ""}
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
        className="danger"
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
          onDeselect();
          onChange();
        }}
      >
        Quitar servidor
      </button>
    </InspBase>
  );
}

function InspBase({
  titulo,
  icono,
  children,
}: {
  titulo: string;
  icono: string;
  children: React.ReactNode;
}) {
  return (
    <div className="wf-insp-body">
      <div className="wf-insp-head">
        <span className="wf-ico lg">{icono}</span>
        <strong>{titulo}</strong>
      </div>
      {children}
    </div>
  );
}

/** Editor del nodo central: modelo y prompt. */
function InspAgente({
  app,
  patch,
}: {
  app: AppRow;
  patch: (d: Record<string, unknown>) => Promise<void>;
}) {
  const [provider, setProvider] = useState<Provider>(app.provider);
  const [model, setModel] = useState(app.model);
  const [prompt, setPrompt] = useState(app.systemPrompt);
  const [msg, setMsg] = useState("");
  const info = findModel(provider, model);

  return (
    <div className="wf-insp-body">
      <div className="wf-insp-head">
        <span className="wf-ico lg">🤖</span>
        <strong>El agente</strong>
      </div>

      <label>
        Proveedor
        <select
          value={provider}
          onChange={(e) => {
            const p = e.target.value as Provider;
            setProvider(p);
            setModel(MODEL_CATALOG[p][1]?.id ?? MODEL_CATALOG[p][0].id);
          }}
        >
          <option value="anthropic">anthropic (Claude)</option>
          <option value="openai">openai</option>
        </select>
      </label>

      <label>
        Modelo
        <select value={model} onChange={(e) => setModel(e.target.value)}>
          {MODEL_CATALOG[provider].map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} — ${m.inPrice}/${m.outPrice}
            </option>
          ))}
          {!MODEL_CATALOG[provider].some((m) => m.id === model) && (
            <option value={model}>{model} (personalizado)</option>
          )}
        </select>
      </label>
      {info && <p className="hint" style={{ marginTop: 0 }}>{info.hint}</p>}

      <label>
        Prompt de sistema
        <textarea
          rows={9}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>

      <div className="row-actions">
        <button
          onClick={async () => {
            await patch({ provider, model, systemPrompt: prompt });
            setMsg("Guardado ✓");
            setTimeout(() => setMsg(""), 1800);
          }}
        >
          Guardar
        </button>
        {msg && <span className="msg">{msg}</span>}
      </div>
    </div>
  );
}
