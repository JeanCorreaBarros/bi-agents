"use client";

/**
 * Demo animada de la web pública: el agente trabajando en el computador del
 * usuario (app de escritorio). Hay varios escenarios; cada uno es una lista de
 * pasos y en cada paso cambia lo que se ve: el cursor del agente se mueve,
 * se abren ventanas, aparecen archivos y carpetas, los archivos se mueven…
 * Los escenarios se suceden solos y también se pueden elegir con las pestañas.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ELENCO } from "./Personas";

const AGENTE = ELENCO[0];

/* ---------- Modelo ---------- */

type AppId = "correo" | "archivos" | "hoja" | "navegador" | "calendario";
type VentanaId = "bandeja" | "mensaje" | "redactar" | "hoja" | "calendario" | "navegador";
type TipoIcono = "carpeta" | "pdf" | "img" | "xls" | "csv";

type Paso = {
  /** Lo que hace, en lenguaje normal. */
  t: string;
  /** La función que ejecuta por debajo. */
  fn: string;
  /** Posición del cursor del agente, en % del escritorio. */
  cursor: [number, number];
  ventana?: VentanaId;
  app?: AppId;
  aviso?: string;
};

type Icono = {
  id: string;
  tipo: TipoIcono;
  nombre: string;
  /** Posición en % del escritorio. */
  pos: [number, number];
  /** Paso en el que aparece (por defecto, desde el principio). */
  desde?: number;
  /** Paso en el que entra en una carpeta, y a qué carpeta. */
  dentro?: { paso: number; carpeta: string };
};

type Escenario = {
  id: string;
  titulo: string;
  /** Color del ejemplo (icono de la pestaña). */
  color: string;
  /** Trazos SVG del icono (viewBox 24). */
  icono: ReactNode;
  pasos: Paso[];
  iconos: Icono[];
};

/** Posiciones del dock (en % del escritorio). */
const DOCK: { id: AppId; nombre: string; x: number }[] = [
  { id: "correo", nombre: "Correo", x: 37 },
  { id: "archivos", nombre: "Archivos", x: 44.5 },
  { id: "hoja", nombre: "Hoja de cálculo", x: 52 },
  { id: "navegador", nombre: "Navegador", x: 59.5 },
  { id: "calendario", nombre: "Calendario", x: 67 },
];
const Y_DOCK = 92;
const dock = (id: AppId): [number, number] => [DOCK.find((d) => d.id === id)!.x, Y_DOCK];

const ESCENARIOS: Escenario[] = [
  {
    id: "adjuntos",
    titulo: "Adjuntos → carpeta → reenvío",
    color: "#38bdf8",
    icono: (
      <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
    ),
    pasos: [
      { t: "Abre el correo", fn: 'apps.abrir("Correo")', cursor: dock("correo"), ventana: "bandeja", app: "correo" },
      { t: "Lee el correo con 3 facturas", fn: 'correo.leer("Facturas de diciembre")', cursor: [55, 30], ventana: "mensaje", app: "correo" },
      { t: "Descarga los adjuntos", fn: "correo.descargarAdjuntos()", cursor: [62, 56], ventana: "mensaje", app: "correo" },
      { t: "Crea una carpeta en el escritorio", fn: 'archivos.crearCarpeta("Facturas diciembre")', cursor: [9, 66], app: "archivos" },
      { t: "Guarda los archivos en la carpeta", fn: 'archivos.mover(3, "Facturas diciembre")', cursor: [9, 66], app: "archivos" },
      { t: "Redacta un correo con la carpeta adjunta", fn: 'correo.redactar({ para: "contabilidad", adjunto })', cursor: [60, 40], ventana: "redactar", app: "correo" },
      { t: "Envía el correo", fn: "correo.enviar()", cursor: [84, 70], ventana: "redactar", app: "correo", aviso: "Correo enviado a Contabilidad" },
    ],
    iconos: [
      { id: "f1", tipo: "pdf", nombre: "Factura_101.pdf", pos: [9, 12], desde: 2, dentro: { paso: 4, carpeta: "c1" } },
      { id: "f2", tipo: "pdf", nombre: "Factura_102.pdf", pos: [9, 30], desde: 2, dentro: { paso: 4, carpeta: "c1" } },
      { id: "f3", tipo: "pdf", nombre: "Factura_103.pdf", pos: [9, 48], desde: 2, dentro: { paso: 4, carpeta: "c1" } },
      { id: "c1", tipo: "carpeta", nombre: "Facturas diciembre", pos: [9, 66], desde: 3 },
    ],
  },
  {
    id: "ordenar",
    titulo: "Ordenar el escritorio",
    color: "#a78bfa",
    icono: (
      <>
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M8 13h8M8 16h5" />
      </>
    ),
    pasos: [
      { t: "Revisa los archivos del escritorio", fn: 'archivos.listar("Escritorio")', cursor: [50, 45] },
      { t: "Crea una carpeta por tipo", fn: 'archivos.crearCarpeta("Documentos", "Imágenes", "Hojas")', cursor: [9, 66], app: "archivos" },
      { t: "Mueve los PDF a Documentos", fn: 'archivos.mover("*.pdf", "Documentos")', cursor: [9, 30], app: "archivos" },
      { t: "Mueve las imágenes", fn: 'archivos.mover("*.jpg", "Imágenes")', cursor: [9, 48], app: "archivos" },
      { t: "Mueve las hojas de cálculo", fn: 'archivos.mover("*.xlsx", "Hojas")', cursor: [9, 66], app: "archivos", aviso: "6 archivos ordenados en 3 carpetas" },
    ],
    iconos: [
      { id: "a", tipo: "pdf", nombre: "Contrato.pdf", pos: [34, 18], dentro: { paso: 2, carpeta: "d1" } },
      { id: "b", tipo: "img", nombre: "Logo.jpg", pos: [52, 26], dentro: { paso: 3, carpeta: "d2" } },
      { id: "c", tipo: "xls", nombre: "Costos.xlsx", pos: [72, 16], dentro: { paso: 4, carpeta: "d3" } },
      { id: "d", tipo: "pdf", nombre: "Propuesta.pdf", pos: [44, 56], dentro: { paso: 2, carpeta: "d1" } },
      { id: "e", tipo: "img", nombre: "Foto_local.jpg", pos: [66, 50], dentro: { paso: 3, carpeta: "d2" } },
      { id: "f", tipo: "xls", nombre: "Ventas.xlsx", pos: [84, 40], dentro: { paso: 4, carpeta: "d3" } },
      { id: "d1", tipo: "carpeta", nombre: "Documentos", pos: [9, 30], desde: 1 },
      { id: "d2", tipo: "carpeta", nombre: "Imágenes", pos: [9, 48], desde: 1 },
      { id: "d3", tipo: "carpeta", nombre: "Hojas", pos: [9, 66], desde: 1 },
    ],
  },
  {
    id: "informe",
    titulo: "Informe semanal",
    color: "#22c55e",
    icono: (
      <>
        <path d="M3 3v18h18" />
        <path d="M8 16v-4M12 16V8M16 16v-6M20 16V6" />
      </>
    ),
    pasos: [
      { t: "Abre la hoja de ventas", fn: 'apps.abrir("Hoja de cálculo", "Ventas.xlsx")', cursor: dock("hoja"), ventana: "hoja", app: "hoja" },
      { t: "Calcula los totales", fn: 'hoja.sumar("C2:C6")', cursor: [66, 55], ventana: "hoja", app: "hoja" },
      { t: "Crea el gráfico", fn: 'hoja.grafico("barras")', cursor: [80, 38], ventana: "hoja", app: "hoja" },
      { t: "Exporta el informe a PDF", fn: 'archivos.exportarPDF("Informe semanal.pdf")', cursor: [9, 12], app: "archivos" },
      { t: "Se lo envía a gerencia", fn: 'correo.enviar({ para: "gerencia", adjunto })', cursor: [84, 70], ventana: "redactar", app: "correo", aviso: "Informe enviado a Gerencia" },
    ],
    iconos: [{ id: "i1", tipo: "pdf", nombre: "Informe semanal.pdf", pos: [9, 12], desde: 3 }],
  },
  {
    id: "jornada",
    titulo: "Preparar la jornada",
    color: "#f59e0b",
    icono: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
        <path d="m9 15 2 2 4-4" />
      </>
    ),
    pasos: [
      { t: "Abre el calendario del día", fn: 'apps.abrir("Calendario")', cursor: dock("calendario"), ventana: "calendario", app: "calendario" },
      { t: "Entra al CRM en el navegador", fn: 'apps.abrir("Navegador", "crm.miempresa.com")', cursor: dock("navegador"), ventana: "navegador", app: "navegador" },
      { t: "Descarga los pedidos de hoy", fn: 'navegador.descargar("Pedidos_hoy.csv")', cursor: [78, 30], ventana: "navegador", app: "navegador" },
      { t: "Abre el reporte en la hoja de cálculo", fn: 'apps.abrir("Hoja de cálculo", "Pedidos_hoy.csv")', cursor: [9, 12], ventana: "hoja", app: "hoja", aviso: "Jornada lista: 3 reuniones y 18 pedidos" },
    ],
    iconos: [{ id: "p1", tipo: "csv", nombre: "Pedidos_hoy.csv", pos: [9, 12], desde: 2 }],
  },
];

const MS_PASO = 2300;
/** Tamaño de diseño del escritorio simulado (px); luego se escala. */
const ANCHO = 760;
const ALTO = 475;
const MS_FINAL = 3200;

/* ---------- Iconos y piezas ---------- */

const COLOR_TIPO: Record<TipoIcono, string> = {
  carpeta: "#8b5cf6",
  pdf: "#ef4444",
  img: "#38bdf8",
  xls: "#22c55e",
  csv: "#14b8a6",
};

function IconoArchivo({ tipo }: { tipo: TipoIcono }) {
  if (tipo === "carpeta") {
    return (
      <svg viewBox="0 0 48 40" width="46" height="38" aria-hidden>
        <path d="M2 6a4 4 0 0 1 4-4h12l5 5h19a4 4 0 0 1 4 4v3H2z" fill="#7c3aed" />
        <rect x="2" y="11" width="44" height="27" rx="4" fill="url(#lp-esc-carpeta)" />
        <defs>
          <linearGradient id="lp-esc-carpeta" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="1" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  const c = COLOR_TIPO[tipo];
  return (
    <svg viewBox="0 0 40 48" width="34" height="40" aria-hidden>
      <path d="M4 2h22l10 10v32a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#f4f6fd" />
      <path d="M26 2v8a2 2 0 0 0 2 2h8" fill="#d9deee" />
      <rect x="2" y="28" width="30" height="12" rx="2" fill={c} />
      <text x="17" y="37.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">
        {tipo.toUpperCase()}
      </text>
    </svg>
  );
}

function IconoApp({ id }: { id: AppId }) {
  const p = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (id) {
    case "correo":
      return (
        <svg {...p}>
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-10 6L2 7" />
        </svg>
      );
    case "archivos":
      return (
        <svg {...p}>
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z" />
        </svg>
      );
    case "hoja":
      return (
        <svg {...p}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M3 15h18M9 3v18" />
        </svg>
      );
    case "navegador":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
        </svg>
      );
    case "calendario":
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
  }
}

const COLOR_APP: Record<AppId, string> = {
  correo: "linear-gradient(135deg,#3b82f6,#1d4ed8)",
  archivos: "linear-gradient(135deg,#a78bfa,#7c3aed)",
  hoja: "linear-gradient(135deg,#22c55e,#15803d)",
  navegador: "linear-gradient(135deg,#f59e0b,#ea580c)",
  calendario: "linear-gradient(135deg,#f43f5e,#be123c)",
};

function Check({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/** Texto que se escribe solo (efecto máquina de escribir). */
function Tecleo({ children }: { children: string }) {
  return (
    <span className="lp-esc-tecleo" style={{ "--len": children.length } as React.CSSProperties}>
      {children}
    </span>
  );
}

/* ---------- Ventanas ---------- */

function Ventana({ titulo, app, children }: { titulo: string; app: AppId; children: ReactNode }) {
  return (
    <div className="lp-esc-ventana">
      <div className="lp-esc-vbarra">
        <span className="lp-esc-vapp" style={{ background: COLOR_APP[app] }}>
          <IconoApp id={app} />
        </span>
        <strong>{titulo}</strong>
        <span className="lp-esc-vbotones" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="lp-esc-vcuerpo">{children}</div>
    </div>
  );
}

function VentanaContenido({ esc, ventana, paso }: { esc: Escenario; ventana: VentanaId; paso: number }) {
  switch (ventana) {
    case "bandeja":
      return (
        <Ventana titulo="Correo · Bandeja de entrada" app="correo">
          {[
            { de: "Proveedor ABC", asunto: "Facturas de diciembre", adj: true, nuevo: true },
            { de: "Ana (Ventas)", asunto: "Reunión del jueves", adj: false },
            { de: "Banco", asunto: "Extracto mensual", adj: true },
            { de: "Soporte", asunto: "Ticket #2381 resuelto", adj: false },
          ].map((m, n) => (
            <div key={m.asunto} className={`lp-esc-mail ${m.nuevo ? "nuevo" : ""}`} style={{ "--n": n } as React.CSSProperties}>
              <b>{m.de}</b>
              <span>{m.asunto}</span>
              {m.adj && <em>📎</em>}
            </div>
          ))}
        </Ventana>
      );
    case "mensaje": {
      const descargando = paso >= 2;
      return (
        <Ventana titulo="Facturas de diciembre" app="correo">
          <p className="lp-esc-de">
            <b>Proveedor ABC</b> · para ti
          </p>
          <p className="lp-esc-txt">Hola, adjunto las 3 facturas de diciembre. Quedo atento.</p>
          <div className="lp-esc-adjuntos">
            {["Factura_101.pdf", "Factura_102.pdf", "Factura_103.pdf"].map((f, n) => (
              <span key={f} className={`lp-esc-adj ${descargando ? "bajando" : ""}`} style={{ "--n": n } as React.CSSProperties}>
                <IconoArchivo tipo="pdf" />
                <small>{f}</small>
                <i className="lp-esc-adj-barra" />
              </span>
            ))}
          </div>
        </Ventana>
      );
    }
    case "redactar": {
      const informe = esc.id === "informe";
      const enviado = Boolean(esc.pasos[paso]?.aviso);
      return (
        <Ventana titulo="Nuevo mensaje" app="correo">
          <div className="lp-esc-campo">
            <small>Para</small>
            <Tecleo>{informe ? "gerencia@miempresa.com" : "contabilidad@miempresa.com"}</Tecleo>
          </div>
          <div className="lp-esc-campo">
            <small>Asunto</small>
            <Tecleo>{informe ? "Informe semanal de ventas" : "Facturas de diciembre"}</Tecleo>
          </div>
          <p className="lp-esc-txt lp-esc-cuerpo-mail">
            <Tecleo>{informe ? "Adjunto el informe de esta semana." : "Les comparto las facturas de diciembre."}</Tecleo>
          </p>
          <span className="lp-esc-adjunto">
            <IconoArchivo tipo={informe ? "pdf" : "carpeta"} />
            {informe ? "Informe semanal.pdf" : "Facturas diciembre.zip"}
          </span>
          <span className={`lp-esc-enviar ${enviado ? "clic" : ""}`}>Enviar</span>
        </Ventana>
      );
    }
    case "hoja": {
      const pedidos = esc.id === "jornada";
      const total = pedidos || paso >= 1;
      const grafico = !pedidos && paso >= 2;
      const filas = pedidos
        ? [
            ["#1041", "Andina", "$ 1.200"],
            ["#1042", "Del Puerto", "$ 860"],
            ["#1043", "Rivera", "$ 2.430"],
            ["#1044", "Norte", "$ 540"],
          ]
        : [
            ["Lunes", "12", "$ 3.400"],
            ["Martes", "9", "$ 2.150"],
            ["Miércoles", "15", "$ 4.020"],
            ["Jueves", "11", "$ 2.980"],
          ];
      return (
        <Ventana titulo={pedidos ? "Pedidos_hoy.csv" : "Ventas.xlsx"} app="hoja">
          <div className="lp-esc-hoja">
            <div className="lp-esc-tabla">
              <div className="lp-esc-fila cab">
                <span>{pedidos ? "Pedido" : "Día"}</span>
                <span>{pedidos ? "Cliente" : "Ventas"}</span>
                <span>Total</span>
              </div>
              {filas.map((f) => (
                <div key={f[0]} className="lp-esc-fila">
                  {f.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              ))}
              <div className={`lp-esc-fila total ${total ? "visto" : ""}`}>
                <span>Total</span>
                <span>{pedidos ? "18 pedidos" : "47"}</span>
                <span>{pedidos ? "$ 5.030" : "$ 12.550"}</span>
              </div>
            </div>
            {!pedidos && (
              <div className={`lp-esc-grafico ${grafico ? "visto" : ""}`} aria-hidden>
                {[62, 40, 86, 55].map((h, n) => (
                  <i key={n} style={{ "--h": `${h}%`, "--n": n } as React.CSSProperties} />
                ))}
              </div>
            )}
          </div>
        </Ventana>
      );
    }
    case "calendario":
      return (
        <Ventana titulo="Calendario · Hoy" app="calendario">
          {[
            ["9:00", "Reunión de equipo", "#8b5cf6"],
            ["11:30", "Llamada con Distribuidora Andina", "#38bdf8"],
            ["16:00", "Revisión de pedidos", "#22c55e"],
          ].map(([h, t, c], n) => (
            <div key={h} className="lp-esc-evento" style={{ "--c": c, "--n": n } as React.CSSProperties}>
              <b>{h}</b>
              <span>{t}</span>
            </div>
          ))}
        </Ventana>
      );
    case "navegador": {
      const bajando = paso >= 2;
      return (
        <Ventana titulo="Navegador" app="navegador">
          <div className="lp-esc-url">
            <span aria-hidden>🔒</span>
            <Tecleo>crm.miempresa.com/pedidos</Tecleo>
          </div>
          <div className="lp-esc-web">
            <div className="lp-esc-kpis">
              <span>
                <small>Pedidos hoy</small>
                <b>18</b>
              </span>
              <span>
                <small>Por despachar</small>
                <b>7</b>
              </span>
            </div>
            <span className={`lp-esc-boton-web ${bajando ? "clic" : ""}`}>⬇ Descargar CSV</span>
          </div>
          {bajando && (
            <div className="lp-esc-descarga">
              <IconoArchivo tipo="csv" />
              <span>
                Pedidos_hoy.csv
                <i />
              </span>
            </div>
          )}
        </Ventana>
      );
    }
  }
}

/* ---------- Componente principal ---------- */

export function EscritorioLocal() {
  const [e, setE] = useState(0);
  const [paso, setPaso] = useState(0);
  const [visible, setVisible] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const monitor = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  const esc = ESCENARIOS[e];
  const actual = esc.pasos[paso];
  const ultimo = paso === esc.pasos.length - 1;

  useEffect(() => {
    const nodo = caja.current;
    if (!nodo) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const obs = new IntersectionObserver(([x]) => setVisible(x.isIntersecting), { threshold: 0.2 });
    obs.observe(nodo);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(
      () => {
        if (ultimo) {
          setE((x) => (x + 1) % ESCENARIOS.length);
          setPaso(0);
        } else {
          setPaso((p) => p + 1);
        }
      },
      ultimo ? MS_FINAL : MS_PASO,
    );
    return () => clearTimeout(t);
  }, [visible, paso, e, ultimo]);

  // El escritorio se dibuja a un tamaño fijo y se escala al ancho disponible,
  // así se ve igual en una pantalla grande que en un móvil.
  useEffect(() => {
    const nodo = monitor.current;
    if (!nodo) return;
    const ro = new ResizeObserver(([x]) => setEscala(x.contentRect.width / ANCHO));
    ro.observe(nodo);
    return () => ro.disconnect();
  }, []);

  function elegir(n: number) {
    setE(n);
    setPaso(0);
  }

  // Cuántos archivos hay ya dentro de cada carpeta (para el contador).
  const dentroDe = (carpeta: string) =>
    esc.iconos.filter((i) => i.dentro?.carpeta === carpeta && paso >= i.dentro.paso).length;

  return (
    <div className="lp-esc" ref={caja}>
      <div className="lp-esc-tabs" role="tablist" aria-label="Ejemplos de tareas en el computador">
        {ESCENARIOS.map((s, n) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={n === e}
            className={n === e ? "activo" : ""}
            onClick={() => elegir(n)}
          >
            <span className="lp-esc-tab-ic" style={{ "--c": s.color } as React.CSSProperties} aria-hidden>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {s.icono}
              </svg>
            </span>
            {s.titulo}
            {n === e && (
              <i
                className="lp-esc-tab-barra"
                key={`${s.id}-${visible}`}
                style={{ "--dur": `${(esc.pasos.length - 1) * MS_PASO + MS_FINAL}ms` } as React.CSSProperties}
              />
            )}
          </button>
        ))}
      </div>

      <div className="lp-esc-grid">
        {/* Registro del agente: pasos y funciones */}
        <div className="lp-esc-log">
          <div className="lp-esc-log-top">
            <span className="lp-esc-log-av" style={{ background: AGENTE.color }}>
              {AGENTE.foto && <img src={AGENTE.foto} alt="" />}
            </span>
            <div>
              <strong>{AGENTE.nombre} en tu computador</strong>
              <small>
                <i aria-hidden /> Control del equipo activo
              </small>
            </div>
          </div>
          <ol className="lp-esc-pasos" key={esc.id}>
            {esc.pasos.map((p, n) => {
              const estado = n < paso || (ultimo && n === paso) ? "hecho" : n === paso ? "ahora" : "luego";
              return (
                <li key={p.t} className={estado} style={{ "--n": n } as React.CSSProperties}>
                  <span className="lp-esc-estado" aria-hidden>
                    {estado === "hecho" ? <Check /> : estado === "ahora" ? <i className="lp-esc-giro" /> : n + 1}
                  </span>
                  <div>
                    <span>{p.t}</span>
                    <code>{p.fn}</code>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Escritorio simulado */}
        <div className="lp-esc-pantalla" aria-label={`Demostración: ${esc.titulo}`}>
          <div className="lp-esc-monitor" ref={monitor} style={{ height: ALTO * escala }}>
            <div className="lp-esc-fondo" key={esc.id} style={{ transform: `scale(${escala})` }}>
              {esc.iconos.map((i) => {
                if (paso < (i.desde ?? 0)) return null;
                const dentro = i.dentro && paso >= i.dentro.paso;
                const destino = dentro ? esc.iconos.find((c) => c.id === i.dentro!.carpeta)?.pos : undefined;
                const [x, y] = destino ?? i.pos;
                const cuenta = i.tipo === "carpeta" ? dentroDe(i.id) : 0;
                return (
                  <span
                    key={i.id}
                    className={`lp-esc-icono ${dentro ? "guardado" : ""} ${i.tipo === "carpeta" ? "carpeta" : ""}`}
                    style={{ left: `${x}%`, top: `${y}%` } as React.CSSProperties}
                  >
                    <IconoArchivo tipo={i.tipo} />
                    <small>{i.nombre}</small>
                    {cuenta > 0 && (
                      <b className="lp-esc-cuenta" key={cuenta}>
                        {cuenta}
                      </b>
                    )}
                  </span>
                );
              })}

              {actual.ventana && (
                <div className="lp-esc-vmarco" key={`${esc.id}-${actual.ventana}`}>
                  <VentanaContenido esc={esc} ventana={actual.ventana} paso={paso} />
                </div>
              )}

              {actual.aviso && (
                <div className="lp-esc-aviso" key={`${esc.id}-aviso`}>
                  <span>
                    <Check size={13} />
                  </span>
                  {actual.aviso}
                </div>
              )}

              {/* Cursor del agente */}
              <span
                className="lp-esc-cursor"
                style={{ left: `${actual.cursor[0]}%`, top: `${actual.cursor[1]}%` } as React.CSSProperties}
                aria-hidden
              >
                <svg width="22" height="22" viewBox="0 0 24 24">
                  <path d="M4 2l16 9-7 2-3 7z" fill="#fff" stroke="#1a1b23" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
                <em>{AGENTE.nombre}</em>
                <i className="lp-esc-clic" key={`${esc.id}-${paso}`} />
              </span>

              <div className="lp-esc-dock" aria-hidden />
              {DOCK.map((d) => (
                  <span
                    key={d.id}
                    className={`lp-esc-dapp ${actual.app === d.id ? "abierta" : ""}`}
                    style={{ background: COLOR_APP[d.id], left: `${d.x}%`, top: `${Y_DOCK}%` }}
                    title={d.nombre}
                  >
                    <IconoApp id={d.id} />
                  </span>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
