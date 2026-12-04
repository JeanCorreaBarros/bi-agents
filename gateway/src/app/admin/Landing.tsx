"use client";

/**
 * Web pública de Bi-Agents: lo que se ve en /admin sin sesión.
 *
 * Antes era solo la pantalla de acceso. Ahora presenta el producto por
 * secciones (plataforma, cómo funciona, agentes, planes, seguridad) y el
 * formulario de acceso vive en la portada, a la derecha del titular, y en
 * una ventana que abre "Iniciar sesión" desde cualquier punto de la página.
 */

import { useEffect, useState, type ReactNode } from "react";
import Logo from "./Logo";
import { ELENCO } from "./Personas";
import { MENSAJE_ACCESO, enlaceWhatsApp } from "./contacto";
import { AgentesCarrusel } from "./AgentesCarrusel";
import { EscritorioLocal } from "./EscritorioLocal";
import { AprendizajeVivo } from "./AprendizajeVivo";
import { PieDePagina } from "./PieDePagina";
import { AvisoCookies } from "./Cookies";
import "./landing.css";

const PROTA = ELENCO[0];
const CON_FOTO = ELENCO.filter((p) => p.foto);
const PROXIMOS = ELENCO.length - CON_FOTO.length;
/**
 * Equipo que acompaña la pantalla de inicio de sesión, de izquierda a derecha:
 * la protagonista al centro y delante, el resto escalonado detrás.
 */
const POSICIONES_ACCESO: Record<string, string> = { sofia: "p1", gael: "p2", valeria: "p3", shawn: "p4", camila: "p5" };
const EQUIPO_ACCESO = CON_FOTO.filter((p) => POSICIONES_ACCESO[p.id]);
/** Los dos que asoman detrás de la protagonista en la portada (siempre Gael y Shawn). */
const DETRAS = ["gael", "shawn"]
  .map((id) => CON_FOTO.find((p) => p.id === id))
  .filter((p): p is (typeof CON_FOTO)[number] => !!p);

type Props = {
  /** El formulario de acceso ya montado (tarjeta de vidrio). */
  acceso: ReactNode;
};

const NAV = [
  { href: "#plataforma", label: "Plataforma" },
  { href: "#agentes", label: "Agentes" },
  { href: "#planes", label: "Planes" },
];

const Icono = {
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  code: (
    <>
      <path d="m16 18 6-6-6-6" />
      <path d="m8 6-6 6 6 6" />
    </>
  ),
  monitor: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  tools: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />,
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5M12 7v5l4 2" />
    </>
  ),
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  users: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  list: (
    <>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3 6h.01M3 12h.01M3 18h.01" />
    </>
  ),
  key: <path d="m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4" />,
  plug: (
    <>
      <path d="M12 22v-5M9 8V2M15 8V2" />
      <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  arrow: <path d="M5 12h14M12 5l7 7-7 7" />,
};

function Ico({ d, size = 20 }: { d: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {d}
    </svg>
  );
}

/** Agente que aún no tiene foto: solo el contorno de una persona. */
function SiluetaContorno() {
  return (
    <svg className="lp-contorno" viewBox="0 0 96 96" aria-hidden>
      <circle cx="48" cy="37" r="16" />
      <path d="M16 92c3-20 16-31 32-31s29 11 32 31" />
    </svg>
  );
}

const CAPACIDADES = [
  { i: Icono.chat, t: "Widget embebible", d: "Un chat listo para tu web o app: con npm en React/Next, o con un solo <script> en cualquier sitio." },
  { i: Icono.code, t: "API compatible con OpenAI", d: "Tus otras aplicaciones hablan con el agente por /v1/chat/completions, con claves propias y revocables." },
  { i: Icono.monitor, t: "App de escritorio", d: "Agente Orbe vive en el escritorio de tu equipo: un clic y abres la conversación." },
  { i: Icono.tools, t: "Herramientas y MCP", d: "El agente consulta datos reales de tu sistema. Importa tu Swagger o conecta un servidor MCP." },
  { i: Icono.bell, t: "Proactividad", d: "Recomienda por su cuenta cuando pasa algo en tu app, sin esperar a que le pregunten." },
  { i: Icono.history, t: "Historial por usuario", d: "Cada persona recupera sus conversaciones; tú decides cuántos días se guardan." },
];

/** Ejemplos de lo que un mismo agente puede llegar a ser. */
const PUEDE_SER = ["Facturación", "Inventario", "Nómina", "Logística", "Compras", "Soporte técnico", "Cobranza", "Tu proceso interno"];

const PASOS = [
  { i: Icono.users, t: "Crea el agente", d: "Nombre, personalidad, color y forma de responder. Desde el panel, sin código." },
  { i: Icono.key, t: "Elige el cerebro", d: "OpenAI o Claude, el modelo que quieras y un proveedor de respaldo si el principal falla." },
  { i: Icono.plug, t: "Dale herramientas", d: "Conecta tus APIs, servidores MCP o los integrados de archivos, Excel y Word." },
  { i: Icono.chat, t: "Ponlo a trabajar", d: "Instala el widget, usa la API o la app de escritorio. Listo para tu equipo y tus clientes." },
];

function IconoWhatsApp() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}

const PLANES = [
  {
    n: "Inicial",
    a: "1 agente",
    d: "Para empezar a automatizar tu primer proceso con IA.",
    f: ["Widget para tu web", "OpenAI o Claude", "Historial de conversaciones", "Panel de administración"],
  },
  {
    n: "Equipo",
    a: "Hasta 5 agentes",
    d: "Varios agentes aprendiendo tus procesos, coordinados desde un solo panel.",
    f: ["Todo lo del plan Inicial", "Herramientas, Swagger y MCP", "Proactividad", "Usuarios y roles", "App de escritorio"],
    destacado: true,
  },
  {
    n: "Empresa",
    a: "Más de 5 agentes",
    d: "Para organizaciones con muchos procesos: acordamos contigo cuántos agentes necesitas.",
    f: ["Todo lo del plan Equipo", "API para tus aplicaciones", "Auditoría y moderación", "Despliegue en tu infraestructura"],
  },
];

const SEGURIDAD = [
  { i: Icono.lock, t: "Claves cifradas", d: "Las claves de proveedor se guardan con AES-256-GCM y nunca llegan al navegador." },
  { i: Icono.users, t: "Roles y permisos", d: "Propietario, administrador y lector. Cada agente solo usa las herramientas que el usuario tiene permitidas." },
  { i: Icono.list, t: "Trazabilidad", d: "Auditoría de cada herramienta ejecutada: quién, qué y cuándo." },
  { i: Icono.shield, t: "Moderación y límites", d: "Filtros de entrada y salida, límites por usuario y orígenes permitidos." },
];

/* ---------- Conversación animada del widget (sección equipo) ---------- */

type Persona = (typeof CON_FOTO)[number];
const porId = (id: string) => CON_FOTO.find((p) => p.id === id) as Persona;

/**
 * Escenas de la demo: en cada vuelta habla un agente distinto, que consulta a
 * otros dos antes de responder. Así se ve a todo el equipo trabajando junto.
 */
const ESCENAS = [
  {
    prota: "valeria",
    cargo: "Auxiliar contable",
    pregunta: "¿Cómo vamos en ventas y a quién debo cobrar?",
    consultas: [
      { id: "gael", que: "las ventas del mes" },
      { id: "camila", que: "la cartera vencida" },
    ],
    respuesta: (
      <>
        Vamos <b>+12%</b> este mes. Camila tiene 3 facturas vencidas: Café del Puerto, Textiles Rivera y Andina.
      </>
    ),
    chips: ["Envíales un recordatorio", "Exportar a Excel"],
  },
  {
    prota: "gael",
    cargo: "Asesor comercial",
    pregunta: "¿Puedo prometer el pedido de Café del Puerto para mañana?",
    consultas: [
      { id: "shawn", que: "el stock en bodega" },
      { id: "sofia", que: "las rutas de despacho" },
    ],
    respuesta: (
      <>
        Sí: hay <b>150</b> unidades en bodega y Sofía tiene cupo en la ruta de mañana a las 9 a.&nbsp;m.
      </>
    ),
    chips: ["Confirmar pedido", "Avisar al cliente"],
  },
  {
    prota: "sofia",
    cargo: "Coordinadora de logística",
    pregunta: "¿Qué despachos salen hoy y cuáles ya están pagados?",
    consultas: [
      { id: "shawn", que: "los pedidos listos" },
      { id: "valeria", que: "los pagos recibidos" },
    ],
    respuesta: (
      <>
        Salen <b>8</b> despachos: 6 ya están pagados y 2 esperan la confirmación de Valeria.
      </>
    ),
    chips: ["Ver la ruta", "Imprimir guías"],
  },
  {
    prota: "shawn",
    cargo: "Jefe de inventario",
    pregunta: "¿Qué productos debo reponer esta semana?",
    consultas: [
      { id: "gael", que: "las ventas por producto" },
      { id: "sofia", que: "los pedidos en camino" },
    ],
    respuesta: (
      <>
        Repón <b>4</b> productos. El café molido se agota en 5 días al ritmo de ventas que ve Gael.
      </>
    ),
    chips: ["Crear orden de compra", "Exportar a Excel"],
  },
  {
    prota: "camila",
    cargo: "Gestora de cobranza",
    pregunta: "¿A quién llamo hoy por pagos pendientes?",
    consultas: [
      { id: "valeria", que: "las facturas vencidas" },
      { id: "gael", que: "el historial del cliente" },
    ],
    respuesta: (
      <>
        Empieza por <b>Textiles Rivera</b>: debe $3,2&nbsp;M y, según Gael, paga en cuanto se le recuerda.
      </>
    ),
    chips: ["Llámalos por mí", "Enviar correo"],
  },
].filter((e) => porId(e.prota) && e.consultas.every((c) => porId(c.id)));

/**
 * Fases de cada escena, con lo que dura cada una (ms):
 * 0 saludo · 1 el usuario teclea · 2 envía · 3 el agente escribe ·
 * 4 consulta al primer compañero · 5 al segundo · 6 escribe la respuesta ·
 * 7 responde · 8 sugerencias (pausa larga) · 9 se desvanece y pasa a la siguiente escena.
 */
const DURACION_FASES = [1000, 1900, 700, 900, 1700, 1700, 1000, 900, 3800, 600];
const FASE_FINAL = 8;
const FASE_SALIDA = 9;
/** Fase en la que se consulta a cada compañero (por su posición). */
const FASE_CONSULTA = [4, 5];

/** Avanza las fases en bucle solo mientras la escena está en pantalla. */
function useConversacion() {
  const [fase, setFase] = useState(FASE_FINAL);
  const [escena, setEscena] = useState(0);
  const [visible, setVisible] = useState(false);
  const [nodo, setNodo] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!nodo) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    obs.observe(nodo);
    return () => obs.disconnect();
  }, [nodo]);

  useEffect(() => {
    if (!visible) return;
    // Al entrar en pantalla, la conversación empieza desde el saludo.
    setFase(0);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => {
      if (fase === FASE_SALIDA) setEscena((e) => (e + 1) % ESCENAS.length);
      setFase((f) => (f + 1) % DURACION_FASES.length);
    }, DURACION_FASES[fase]);
    return () => clearTimeout(t);
  }, [fase, visible]);

  const e = ESCENAS[escena];
  /** A quién consulta en este momento (si está consultando). */
  const consultado = e.consultas[FASE_CONSULTA.indexOf(fase)]?.id;
  /** El protagonista "trabaja" mientras escribe, consulta y responde. */
  const trabajando = fase >= 3 && fase <= 7;
  return { fase, escena: e, consultado, trabajando, ref: setNodo };
}

/** Acciones de la barra lateral, como en la app de escritorio. */
const RIEL = [
  { id: "ajustes", t: "Ajustes", i: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></> },
  { id: "carpeta", t: "Carpeta de trabajo", i: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /> },
  { id: "nueva", t: "Nueva conversación", i: <><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></> },
  { id: "equipo", t: "Consultas al equipo", i: Icono.users },
  { id: "historial", t: "Historial", i: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> },
  { id: "copiar", t: "Copiar respuesta", i: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></> },
  { id: "clave", t: "Vinculación", i: Icono.key, salir: true },
  { id: "salir", t: "Salir", i: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>, salir: true },
];

/**
 * Arco sobre "Tu equipo" entre quien pregunta y quien responde, con un punto
 * de luz que viaja de uno a otro. Las posiciones salen de la fila (todos
 * miden lo mismo y se reparten el ancho).
 */
function ArcoConsulta({ desde, hasta }: { desde: number; hasta: number }) {
  if (desde < 0 || hasta < 0) return null;
  const izq = Math.min(desde, hasta);
  const der = Math.max(desde, hasta);
  const centro = (i: number) => `calc(26px + ${i} * (100% - 52px) / (var(--total) - 1))`;
  return (
    <span
      className={`lp-equipo-arco ${hasta < desde ? "al-reves" : ""}`}
      style={{ left: centro(izq), width: `calc(${centro(der)} - ${centro(izq)})` }}
      aria-hidden
    >
      <svg viewBox="0 0 100 24" preserveAspectRatio="none">
        <path d="M0 24 Q50 -8 100 24" />
      </svg>
    </span>
  );
}

/** Burbuja de "escribiendo…" con tres puntos. */
function Escribiendo() {
  return (
    <span className="lp-wg-escribe" aria-label="Escribiendo">
      <i />
      <i />
      <i />
    </span>
  );
}

export function Landing({ acceso }: Props) {
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(false);
  const { fase, escena, consultado, trabajando, ref: escenaWidget } = useConversacion();
  const hablante = porId(escena.prota);

  // Con la ventana de acceso abierta, la página de detrás no se mueve:
  // se bloquea el scroll (sin que el contenido salte por la barra) y Escape cierra.
  useEffect(() => {
    if (!modal) return;
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && setModal(false);
    window.addEventListener("keydown", cerrar);
    const html = document.documentElement;
    const barra = window.innerWidth - html.clientWidth;
    const antes = { overflow: html.style.overflow, padding: document.body.style.paddingRight };
    html.style.overflow = "hidden";
    if (barra > 0) document.body.style.paddingRight = `${barra}px`;
    return () => {
      window.removeEventListener("keydown", cerrar);
      html.style.overflow = antes.overflow;
      document.body.style.paddingRight = antes.padding;
    };
  }, [modal]);

  const abrirAcceso = () => {
    setMenu(false);
    setModal(true);
  };

  return (
    <div className="lp">
      <div className="lp-halo" aria-hidden />

      {/* ---------- Barra superior ---------- */}
      <header className="lp-nav" inert={modal || undefined}>
        <div className="lp-wrap lp-nav-in">
          <a href="#inicio" className="lp-logo">
            <Logo size={30} />
            <span>
              Bi-<strong>Agents</strong>
            </span>
          </a>
          <nav className={`lp-links ${menu ? "abierto" : ""}`}>
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenu(false)}>
                {n.label}
              </a>
            ))}
            <a href="/admin/docs/README" onClick={() => setMenu(false)}>
              Documentación
            </a>
            {/* En móvil el botón de la barra no cabe: va dentro del menú. */}
            <a className="lp-links-solicitar" href={enlaceWhatsApp(MENSAJE_ACCESO)} target="_blank" rel="noopener noreferrer" onClick={() => setMenu(false)}>
              Solicitar acceso
            </a>
          </nav>
          <div className="lp-nav-acc">
            <button type="button" className="lp-nav-entrar" onClick={abrirAcceso}>
              Iniciar sesión
            </button>
            <a className="lp-btn lp-btn-sm lp-nav-solicitar" href={enlaceWhatsApp(MENSAJE_ACCESO)} target="_blank" rel="noopener noreferrer">
              Solicitar acceso <Ico d={Icono.arrow} size={15} />
            </a>
            <button
              type="button"
              className="lp-burger"
              aria-label={menu ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {menu ? <path d="M18 6 6 18M6 6l12 12" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main inert={modal || undefined}>
        {/* ---------- Portada ---------- */}
        <section id="inicio" className="lp-hero lp-wrap">
          <div className="lp-hero-txt">
            <span className="lp-eyebrow">
              <i aria-hidden /> Personas y agentes IA, en un solo lugar
            </span>
            <h1>
              Agentes de IA que trabajan <span className="lp-grad">con tu equipo.</span>
            </h1>
            <p className="lp-lead">
              Bi-Agents crea, conecta y gobierna agentes de inteligencia artificial
              para cada área de tu empresa: con tus datos, tus herramientas y tus permisos.
            </p>
            <div className="lp-ctas">
              <button type="button" className="lp-btn" onClick={abrirAcceso}>
                Entrar al panel <Ico d={Icono.arrow} size={17} />
              </button>
              <a href="#agentes" className="lp-btn lp-btn-ghost">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                Conocer los agentes
              </a>
            </div>
            <div className="lp-social">
              <div className="lp-stack">
                {CON_FOTO.map((p, i) => (
                  <span key={p.id} className="lp-stack-foto" style={{ zIndex: 9 - i, background: p.color }}>
                    <img src={p.foto} alt={p.nombre} />
                  </span>
                ))}
                {PROXIMOS > 0 && <span className="lp-stack-mas">+{PROXIMOS}</span>}
              </div>
              <div>
                <strong>{new Intl.ListFormat("es").format(CON_FOTO.map((p) => p.nombre))}, ya disponibles</strong>
                <small>{PROXIMOS === 1 ? "1 agente más" : `${PROXIMOS} agentes más`}, próximamente</small>
              </div>
            </div>
          </div>

          {/* Retrato de la agente protagonista, el resto del equipo detrás y tarjetas flotantes. */}
          <div className="lp-escena" aria-label={`${PROTA.nombre}, agente de Bi-Agents`}>
            <div className="lp-orbita" aria-hidden />
            <div className="lp-orbita lp-orbita-2" aria-hidden />
            {DETRAS.map((p, n) => (
              <div key={p.id} className={`lp-retrato lp-retrato-foto lp-retrato-atras ${n === 0 ? "izq" : "der"}`}>
                <img src={p.foto} alt={`${p.nombre}, agente de Bi-Agents`} />
              </div>
            ))}
            <div className="lp-retrato lp-retrato-foto">
              <img src={PROTA.foto} alt={`${PROTA.nombre}, agente de Bi-Agents`} />
            </div>

            <div className="lp-flota lp-flota-tareas">
              <div className="lp-flota-cab">
                <span className="lp-ic lp-ic-sm">
                  <Ico d={Icono.list} size={16} />
                </span>
                <div>
                  <strong>Trabajando ahora</strong>
                  <small>3 tareas en curso</small>
                </div>
              </div>
              <ul>
                <li className="hecho">
                  <Ico d={Icono.check} size={14} /> Ventas de la semana
                </li>
                <li className="hecho">
                  <Ico d={Icono.check} size={14} /> Cotización enviada
                </li>
                <li>
                  <span className="lp-carga" aria-hidden /> Seguimiento de leads
                </li>
              </ul>
            </div>

            <div className="lp-flota lp-flota-chat">
              <div className="lp-flota-cab">
                <span className="lp-mini lp-mini-foto" style={{ background: PROTA.color }}>
                  <img src={PROTA.foto} alt="" />
                </span>
                <div>
                  <strong>{PROTA.nombre}</strong>
                  <small>
                    <i className="lp-punto" aria-hidden /> Agente de Bi-Agents · en línea
                  </small>
                </div>
              </div>
              <p className="lp-burbuja">Esta semana vendimos un 12% más. ¿Te preparo el informe?</p>
              <div className="lp-barras" aria-hidden>
                {[38, 52, 44, 66, 58, 80, 92].map((h, i) => (
                  <span key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="lp-chips">
                <span>Sí, en Excel</span>
                <span>Resúmelo</span>
              </div>
            </div>

            <div className="lp-flota lp-flota-pill">
              <i className="lp-punto" aria-hidden /> Conectada a tu CRM
            </div>
          </div>
        </section>

        {/* ---------- Franja de ventajas ---------- */}
        <section className="lp-strip" aria-label="Ventajas">
          <div className="lp-wrap lp-strip-in">
            {[
              { i: Icono.users, t: "Multiagente", d: "Un equipo que aprende" },
              { i: Icono.plug, t: "+50 integraciones", d: "APIs, MCP y archivos" },
              { i: Icono.bell, t: "Proactivo", d: "Avisa antes de que preguntes" },
              { i: Icono.shield, t: "Seguro", d: "Permisos y trazabilidad" },
            ].map((x) => (
              <div key={x.t} className="lp-strip-item">
                <span className="lp-ic">
                  <Ico d={x.i} />
                </span>
                <div>
                  <strong>{x.t}</strong>
                  <small>{x.d}</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ---------- Plataforma ---------- */}
        <section id="plataforma" className="lp-sec lp-wrap">
          <div className="lp-head">
            <span className="lp-eyebrow">
              <i aria-hidden /> Plataforma
            </span>
            <h2>
              Un gateway. <span className="lp-grad">Todos tus agentes.</span>
            </h2>
            <p>Configura cada agente desde un panel y llévalo a donde trabaja tu gente.</p>
          </div>
          <div className="lp-grid3">
            {CAPACIDADES.map((c) => (
              <article key={c.t} className="lp-card">
                <span className="lp-ic">
                  <Ico d={c.i} />
                </span>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- Cómo funciona ---------- */}
        <section id="como-funciona" className="lp-sec lp-wrap">
          <div className="lp-head">
            <span className="lp-eyebrow">
              <i aria-hidden /> Cómo funciona
            </span>
            <h2>
              De cero a un agente en producción, <span className="lp-grad">en cuatro pasos.</span>
            </h2>
          </div>
          <ol className="lp-pasos">
            {PASOS.map((p, n) => (
              <li key={p.t} className="lp-card lp-paso">
                <span className="lp-paso-n">0{n + 1}</span>
                <span className="lp-ic">
                  <Ico d={p.i} />
                </span>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- Agentes en equipo ---------- */}
        <section className="lp-sec lp-wrap">
          <div className="lp-banda">
            <div className="lp-banda-txt">
              <span className="lp-eyebrow">
                <i aria-hidden /> Trabajo en equipo
              </span>
              <h2>
                No son asistentes sueltos. <span className="lp-grad">Son un equipo.</span>
              </h2>
              <p>
                Ningún agente tiene un puesto fijo: cada uno aprende los procesos que le
                enseñas, con sus propias herramientas y permisos. Mientras uno prepara una
                cotización, otro revisa un pedido y otro atiende a un cliente — todos desde el mismo gateway.
              </p>
              <ul className="lp-checks">
                {[
                  "Un widget de chat en tu web, con una sola línea",
                  "Los agentes se consultan entre sí cuando lo necesitan",
                  "Herramientas y permisos independientes por agente",
                  "Sugerencias proactivas en tiempo real",
                ].map((t) => (
                  <li key={t}>
                    <Ico d={Icono.check} size={16} /> {t}
                  </li>
                ))}
              </ul>
            </div>
            {/* Imagen del widget tal como lo ve un cliente, con el equipo debajo. */}
            <div className="lp-banda-img lp-wg-escena" ref={escenaWidget} aria-label="Vista del widget de chat de Bi-Agents">
              <div className="lp-wg" key={escena.prota}>
                {/* El agente de cuerpo entero detrás, como en la app de escritorio. */}
                <img className="lp-wg-foto" src={hablante.foto} alt="" aria-hidden />

                {/* Barra de acciones, la misma de la app de escritorio. */}
                <div className="lp-wg-riel" aria-hidden>
                  {RIEL.map((r) => (
                    <span
                      key={r.id}
                      className={`lp-wg-riel-b ${r.salir ? "rojo" : ""} ${r.id === "equipo" && consultado ? "activo" : ""}`}
                      title={r.t}
                    >
                      <Ico d={r.i} size={15} />
                    </span>
                  ))}
                </div>

                <div className="lp-wg-cab">
                  <span className="lp-wg-av" style={{ background: hablante.color }}>
                    <img src={hablante.foto} alt="" />
                  </span>
                  <div className="lp-wg-tit">
                    <strong>{hablante.nombre}</strong>
                    <small>{escena.cargo} · Agente IA</small>
                  </div>
                  <span className={`lp-wg-estado ${trabajando ? "ocupado" : ""}`}>
                    <i aria-hidden /> {consultado ? "Consultando…" : trabajando ? "Pensando…" : "En línea"}
                  </span>
                  <span className="lp-wg-btn" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </span>
                </div>

                <div className={`lp-wg-cuerpo ${fase === FASE_SALIDA ? "saliendo" : ""}`}>
                  {fase < 4 && <div className="lp-wg-msg lp-wg-bot lp-wg-vivo visto">¡Hola! Soy {hablante.nombre}. ¿En qué te ayudo hoy?</div>}
                  <div className={`lp-wg-msg lp-wg-yo lp-wg-vivo ${fase >= 2 ? "visto" : ""}`}>{escena.pregunta}</div>

                  {escena.consultas.map((c, n) => {
                    const p = porId(c.id);
                    const desde = FASE_CONSULTA[n];
                    return (
                      <div className="lp-wg-ranura" key={c.id}>
                        {n === 0 && fase === 3 && <Escribiendo />}
                        <div className={`lp-wg-herr lp-wg-vivo ${fase >= desde ? "visto" : ""} ${fase === desde ? "buscando" : ""}`}>
                          <span className="lp-wg-av lp-wg-av-xs" style={{ background: p.color }}>
                            <img src={p.foto} alt="" />
                          </span>
                          {fase === desde ? (
                            <>
                              Le pregunta a <b>{p.nombre}</b> {c.que}
                              <span className="lp-wg-giro" aria-hidden />
                            </>
                          ) : (
                            <>
                              <b>{p.nombre}</b> le pasó {c.que}
                              <Ico d={Icono.check} size={13} />
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div className="lp-wg-ranura">
                    {fase === 6 && <Escribiendo />}
                    <div className={`lp-wg-msg lp-wg-bot lp-wg-vivo ${fase >= 7 ? "visto" : ""}`}>{escena.respuesta}</div>
                  </div>

                  <div className={`lp-wg-chips lp-wg-vivo ${fase >= 8 ? "visto" : ""}`}>
                    {escena.chips.map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                </div>

                <div className="lp-wg-pie">
                  <span className="lp-wg-mas" aria-hidden>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 5 6 9H2v6h4l5 4z" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
                    </svg>
                  </span>
                  <span className={`lp-wg-input ${fase === 1 ? "tecleando" : ""}`}>
                    {fase === 1 ? <span className="lp-wg-tecleo">{escena.pregunta}</span> : `Escríbele a ${hablante.nombre}…`}
                  </span>
                  <span className={`lp-wg-env ${fase === 1 ? "listo" : ""}`} aria-hidden>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                  </span>
                </div>
              </div>

              <span className={`lp-wg-fab ${fase === 2 ? "pulso" : ""}`} aria-hidden>
                <img src={hablante.foto} alt="" />
                <i />
              </span>

              {/* Tu equipo: se ve quién le pregunta a quién, con un arco entre los dos. */}
              <div className="lp-equipo">
                <div className="lp-equipo-cab">
                  <small>Tu equipo</small>
                  <span className="lp-equipo-ahora" key={`${escena.prota}-${consultado ?? (trabajando ? "t" : "x")}`}>
                    {consultado ? (
                      <>
                        <b>{hablante.nombre}</b> le pregunta a <b>{porId(consultado).nombre}</b>
                      </>
                    ) : trabajando ? (
                      <>
                        <b>{hablante.nombre}</b> está respondiendo
                      </>
                    ) : (
                      "Todos en línea"
                    )}
                  </span>
                </div>
                <div className="lp-equipo-fila" style={{ "--total": ELENCO.length } as React.CSSProperties}>
                  {consultado && (
                    <ArcoConsulta
                      desde={ELENCO.findIndex((p) => p.id === escena.prota)}
                      hasta={ELENCO.findIndex((p) => p.id === consultado)}
                    />
                  )}
                  {CON_FOTO.map((p) => {
                    const estado =
                      p.id === consultado ? "responde" : p.id === escena.prota && trabajando ? (consultado ? "pregunta" : "trabaja") : "";
                    return (
                      <span key={p.id} className={`lp-equipo-m ${estado}`} title={p.nombre}>
                        <span className="lp-equipo-av" style={{ background: p.color }}>
                          <img src={p.foto} alt={p.nombre} />
                        </span>
                        <em>{p.nombre}</em>
                      </span>
                    );
                  })}
                  {/* Los que aún no tienen foto: mismo tamaño que el resto, en
                      contorno y con una etiqueta discreta. */}
                  {ELENCO.filter((p) => !p.foto).map((p) => (
                    <span key={p.id} className="lp-equipo-m pronto" title={`${p.nombre} · Próximamente`}>
                      <span className="lp-equipo-av">
                        <SiluetaContorno />
                      </span>
                      <em>{p.nombre}</em>
                      <b className="lp-equipo-tag">Pronto</b>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Conoce a los agentes ---------- */}
        <section id="agentes" className="lp-sec">
          <div className="lp-wrap">
            <div className="lp-head">
              <span className="lp-eyebrow">
                <i aria-hidden /> Agentes
              </span>
              <h2>
                Elige un rostro. <span className="lp-grad">Tú le enseñas el trabajo.</span>
              </h2>
              <p>
                Son las caras de tu equipo, no puestos fijos. Míralos aprender en vivo: contabilidad, atención al
                cliente, facturación… cualquiera puede aprender el proceso que le enseñes y automatizarlo.
              </p>
            </div>
          </div>
          <AgentesCarrusel />
        </section>

        {/* ---------- Aprendizaje de procesos ---------- */}
        <section id="aprendizaje" className="lp-sec lp-wrap">
          <div className="lp-head">
            <span className="lp-eyebrow">
              <i aria-hidden /> Aprendizaje
            </span>
            <h2>
              Enséñales tus procesos. <span className="lp-grad">Aprenden paso a paso.</span>
            </h2>
            <p>
              Le muestras a un agente cómo se hace una tarea en tu empresa. Captura cada evento y cada función, los
              repasa contigo uno a uno y los convierte en un proceso que repite igual cada vez.
            </p>
          </div>

          <AprendizajeVivo />

          {/* Cada agente es lo que le enseñes */}
          <div className="lp-apr-abierto">
            <div className="lp-apr-abierto-txt">
              <h3>
                Cada agente es <span className="lp-grad">lo que le enseñes.</span>
              </h3>
              <p>
                Ningún agente está cerrado a lo que sabe hoy. Valeria, Gael y Shawn no tienen un puesto fijo: son
                rostros, y lo que hacen depende de lo que les enseñes. Cada proceso nuevo se suma a sus habilidades. El mismo agente puede llevar tu facturación, tu
                inventario o ese proceso interno que solo tu equipo conoce.
              </p>
            </div>
            <div className="lp-apr-chips" aria-label="Ejemplos de lo que puede aprender">
              {PUEDE_SER.map((p) => (
                <span key={p}>{p}</span>
              ))}
              <span className="lp-apr-chip-mas">+ lo que necesites</span>
            </div>
          </div>
        </section>

        {/* ---------- El agente en tu computador ---------- */}
        <section id="escritorio" className="lp-sec lp-wrap">
          <div className="lp-head">
            <span className="lp-eyebrow">
              <i aria-hidden /> En tu computador
            </span>
            <h2>
              Tu agente también trabaja <span className="lp-grad">en tu equipo.</span>
            </h2>
            <p>
              Con la app de escritorio, el agente usa tu computador como lo harías tú: abre aplicaciones, crea
              carpetas, descarga archivos del correo, los ordena y envía correos con adjuntos. Tú ves cada paso en
              tiempo real.
            </p>
          </div>

          <EscritorioLocal />

          <div className="lp-esc-garantias">
            {[
              {
                i: Icono.lock,
                k: "PERMISOS",
                t: "Tú das los permisos",
                d: "Eliges qué carpetas y aplicaciones puede usar el agente. Nada fuera de eso.",
              },
              {
                i: Icono.shield,
                k: "APROBACIÓN",
                t: "Confirma lo importante",
                d: "Antes de enviar, borrar o pagar, te pide tu aprobación.",
              },
              {
                i: Icono.history,
                k: "AUDITORÍA",
                t: "Todo queda registrado",
                d: "Cada acción queda en el historial para revisarla cuando quieras.",
              },
            ].map((g, n) => (
              <article key={g.t} className="lp-esc-gar">
                <div className="lp-esc-gar-top">
                  <span className="lp-esc-gar-ic">
                    <Ico d={g.i} size={18} />
                  </span>
                  <code>
                    0{n + 1} · {g.k}
                  </code>
                </div>
                <h3>{g.t}</h3>
                <p>{g.d}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- Planes ---------- */}
        <section id="planes" className="lp-sec lp-wrap">
          <div className="lp-head">
            <span className="lp-eyebrow">
              <i aria-hidden /> Planes
            </span>
            <h2>
              Elige cuántos agentes <span className="lp-grad">trabajan contigo.</span>
            </h2>
          </div>
          <div className="lp-grid3">
            {PLANES.map((p) => (
              <article key={p.n} className={`lp-card lp-plan ${p.destacado ? "destacado" : ""}`}>
                {p.destacado && <span className="lp-plan-tag">Más elegido</span>}
                <h3>{p.n}</h3>
                <span className="lp-plan-agentes">{p.a}</span>
                <p>{p.d}</p>
                <div className="lp-plan-precio">
                  Precio a medida
                  <small>facturación mensual</small>
                </div>
                <ul className="lp-checks">
                  {p.f.map((f) => (
                    <li key={f}>
                      <Ico d={Icono.check} size={16} /> {f}
                    </li>
                  ))}
                </ul>
                <a
                  className={`lp-btn ${p.destacado ? "" : "lp-btn-ghost"}`}
                  href={enlaceWhatsApp(`Hola, me interesa el plan ${p.n} de Bi-Agents. ¿Me pueden dar más información?`)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <IconoWhatsApp /> Empezar con {p.n}
                </a>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- Seguridad ---------- */}
        <section id="seguridad" className="lp-sec lp-wrap">
          <div className="lp-seg">
            <div className="lp-seg-emblema" aria-hidden>
              <Ico d={Icono.shield} size={54} />
            </div>
            <div>
              <span className="lp-eyebrow">
                <i aria-hidden /> Seguridad
              </span>
              <h2>
                La IA trabaja. <span className="lp-grad">Tu empresa manda.</span>
              </h2>
              <div className="lp-seg-grid">
                {SEGURIDAD.map((s) => (
                  <div key={s.t} className="lp-seg-item">
                    <span className="lp-ic lp-ic-ok">
                      <Ico d={s.i} size={18} />
                    </span>
                    <div>
                      <strong>{s.t}</strong>
                      <p>{s.d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Llamada final ---------- */}
        <section className="lp-sec lp-wrap">
          <div className="lp-final">
            <h2>
              Tu próximo compañero de trabajo <span className="lp-grad">puede ser un agente.</span>
            </h2>
            <p>Escríbenos, te damos acceso y creas tu primer agente en minutos.</p>
            <div className="lp-ctas">
              <a className="lp-btn" href={enlaceWhatsApp(MENSAJE_ACCESO)} target="_blank" rel="noopener noreferrer">
                Solicitar acceso <Ico d={Icono.arrow} size={17} />
              </a>
              <a href="/admin/docs/README" className="lp-btn lp-btn-ghost">
                Ver documentación
              </a>
            </div>
          </div>
        </section>
      </main>

      <PieDePagina onEntrar={abrirAcceso} inert={modal} />
      <AvisoCookies />

      {/* Acceso a pantalla completa: formulario a la izquierda y un agente a la derecha. */}
      {modal && (
        <div className="lp-acceso" role="dialog" aria-modal="true" aria-label="Iniciar sesión">
          <div className="lp-acceso-luz" aria-hidden />
          <button type="button" className="lp-acceso-volver" title="Volver (Esc)" onClick={() => setModal(false)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Volver al inicio
          </button>
          <div className="lp-acceso-form">{acceso}</div>
          <div className="lp-acceso-foto" aria-hidden>
            <div className="lp-acceso-aro" />
            {EQUIPO_ACCESO.map((p) => (
              <img key={p.id} className={`lp-acceso-ag ${POSICIONES_ACCESO[p.id]}`} src={p.foto} alt="" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
