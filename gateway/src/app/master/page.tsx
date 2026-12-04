"use client";

/**
 * /master — panel del dueño de la plataforma (superadministrador).
 *
 * Empresas registradas, sus planes y suscripciones, agentes, consumo de IA y
 * facturación. Acceso con MASTER_USER / MASTER_PASSWORD (ver master-auth.ts),
 * independiente de cualquier cuenta de empresa.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Logo from "../admin/Logo";
import { FUNCIONES, guardarFunciones, leerFunciones, type Funcion } from "@/lib/funciones-catalogo";

/* ---------- tipos ---------- */

type Consumo = { mensajes: number; tokens: number; costo: number };
type FilaEmpresa = {
  id: string;
  nombre: string;
  estado: string;
  principal: boolean;
  creada: string;
  plan: { id: string; nombre: string; precio: number; moneda: string; maxAgentes: number; maxMensajesMes: number } | null;
  suscripcion: string;
  pruebaHasta: string | null;
  propietario: { nombre: string; usuario: string; email: string | null } | null;
  usuarios: number;
  agentes: { total: number; activos: number };
  mes: Consumo;
  ultimoAcceso: string | null;
  facturado: number;
  pendiente: number;
  facturasPendientes: number;
};
type Resumen = {
  empresas: number;
  activas: number;
  suspendidas: number;
  enPrueba: number;
  nuevas30d: number;
  agentes: number;
  agentesActivos: number;
  mensajesMes: number;
  tokensMes: number;
  costoMes: number;
  mrr: number;
  pendienteCobro: number;
  facturasPendientes: number;
  cobradoAnio: number;
  altas: { mes: string; empresas: number }[];
};
type Plan = {
  id: string;
  codigo: string;
  nombre: string;
  precioMensual: number;
  moneda: string;
  maxAgentes: number;
  maxMensajesMes: number;
  recargoConsumo: number;
  activo: boolean;
  /** "*" = todas, o ids separados por coma (ver lib/funciones-catalogo). */
  funciones: string;
  _count?: { suscripciones: number };
};
type Factura = {
  id: string;
  numero: string;
  empresaId: string;
  empresa?: { nombre: string };
  periodo: string;
  planNombre: string;
  moneda: string;
  montoPlan: number;
  montoConsumo: number;
  total: number;
  mensajes: number;
  tokens: number;
  estado: string;
  pagadaEn: string | null;
};
type Ficha = {
  empresa: { id: string; nombre: string; estado: string; principal: boolean; creada: string; nit: string; email: string; telefono: string; web: string; direccion: string };
  suscripcion: { estado: string; inicio: string; pruebaHasta: string | null; plan: Plan } | null;
  usuarios: { id: string; name: string; username: string; email: string | null; role: string; active: boolean; lastLogin: string | null }[];
  agentes: { id: string; name: string; slug: string; provider: string; model: string; active: boolean; mensajesMes: number }[];
  facturas: Factura[];
  meses: ({ mes: string } & Consumo)[];
};

/* ---------- formato ---------- */

const num = (n: number) => new Intl.NumberFormat("es").format(Math.round(n));
const dinero = (n: number, moneda = "USD") =>
  new Intl.NumberFormat("es", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(n);
const fecha = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("es", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const mesLargo = (s: string) =>
  new Date(s.length === 7 ? `${s}-01T00:00:00Z` : s).toLocaleDateString("es", { month: "long", year: "numeric", timeZone: "UTC" });
const mesCorto = (s: string) =>
  new Date(`${s}-01T00:00:00Z`).toLocaleDateString("es", { month: "short", timeZone: "UTC" });

const ROLES: Record<string, string> = { owner: "Propietario", admin: "Administrador", viewer: "Lector" };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!r.ok) throw new Error((await r.text()) || `Error ${r.status}`);
  return r.json() as Promise<T>;
}

/* ---------- piezas ---------- */

function Estado({ valor }: { valor: string }) {
  const tono =
    valor === "activa" || valor === "pagada"
      ? "ok"
      : valor === "prueba" || valor === "pendiente"
        ? "aviso"
        : valor === "suspendida" || valor === "vencida"
          ? "mal"
          : "neutro";
  return <span className={`ms-estado ${tono}`}>{valor}</span>;
}

function Tile({ t, v, d }: { t: string; v: string; d?: string }) {
  return (
    <div className="ms-tile">
      <span>{t}</span>
      <strong>{v}</strong>
      {d && <small>{d}</small>}
    </div>
  );
}

/** Altas de empresas por mes: una sola serie, barras finas con tooltip. */
function Altas({ datos }: { datos: { mes: string; empresas: number }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.empresas));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="ms-card ms-altas">
      <div className="ms-card-h">
        <h3>Empresas nuevas por mes</h3>
        <small>Últimos 6 meses</small>
      </div>
      <div className="ms-barras" role="img" aria-label={datos.map((d) => `${mesLargo(d.mes)}: ${d.empresas}`).join(", ")}>
        {datos.map((d, i) => (
          <div
            key={d.mes}
            className="ms-barra-col"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            {hover === i && (
              <div className="ms-tip">
                <b>{num(d.empresas)}</b> {d.empresas === 1 ? "empresa" : "empresas"}
                <small>{mesLargo(d.mes)}</small>
              </div>
            )}
            <div className="ms-barra" style={{ height: `${(d.empresas / max) * 100}%` }} />
            <span>{mesCorto(d.mes)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- acceso ---------- */

function Acceso({ configurado, onDentro }: { configurado: boolean; onDentro: () => void }) {
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [verClave, setVerClave] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErr("");
    setEnviando(true);
    try {
      await api("/api/master/sesion", { method: "POST", body: JSON.stringify({ user, password }) });
      onDentro();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="ms-acceso">
      <form className="ms-acceso-card" onSubmit={entrar}>
        <div className="ms-logo">
          <Logo size={26} />
          <span>
            Bi-<strong>Agents</strong>
          </span>
          <em>Master</em>
        </div>
        <h1>Panel de plataforma</h1>
        <p>Acceso exclusivo del dueño de Bi-Agents.</p>
        {!configurado ? (
          <div className="ms-aviso">
            /master está cerrado. Define <code>MASTER_USER</code> y <code>MASTER_PASSWORD</code> (mínimo 12
            caracteres) en el entorno del servidor y reinícialo.
          </div>
        ) : (
          <>
            <label>
              Usuario
              <input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoFocus required />
            </label>
            <label>
              Contraseña
              <span className="ms-clave">
                <input
                  type={verClave ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="ms-ojo"
                  onClick={() => setVerClave((v) => !v)}
                  aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={verClave}
                  title={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                    <circle cx="12" cy="12" r="3" />
                    {verClave && <path d="M3 3l18 18" />}
                  </svg>
                </button>
              </span>
            </label>
            {err && <p className="ms-err">{err}</p>}
            <button className="ms-btn ms-pri" disabled={enviando}>
              {enviando ? "Entrando…" : "Entrar"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}

/* ---------- ficha: datos de la empresa ---------- */

type DatosFicha = Ficha["empresa"];
const CAMPOS_EMPRESA: { k: keyof DatosFicha; t: string; tipo?: string; max: number }[] = [
  { k: "nombre", t: "Nombre", max: 120 },
  { k: "nit", t: "NIT / identificación", max: 40 },
  { k: "email", t: "Correo", tipo: "email", max: 160 },
  { k: "telefono", t: "Teléfono", max: 40 },
  { k: "web", t: "Web", max: 200 },
  { k: "direccion", t: "Dirección", max: 200 },
];

function DatosEmpresa({ empresa, onGuardar }: { empresa: DatosFicha; onGuardar: (d: Record<string, string>) => Promise<boolean> }) {
  const inicial = () => Object.fromEntries(CAMPOS_EMPRESA.map((c) => [c.k, String(empresa[c.k] ?? "")]));
  const [d, setD] = useState<Record<string, string>>(inicial);
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setD(inicial()), [empresa]);
  const cambiado = CAMPOS_EMPRESA.some((c) => d[c.k] !== String(empresa[c.k] ?? ""));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const bien = await onGuardar(d);
    setGuardando(false);
    if (bien) {
      setOk(true);
      setTimeout(() => setOk(false), 2500);
    }
  }

  return (
    <form className="ms-sec" onSubmit={guardar}>
      <h4>Datos de la empresa</h4>
      <div className="ms-campos">
        {CAMPOS_EMPRESA.map((c) => (
          <label key={c.k}>
            {c.t}
            <input
              type={c.tipo ?? "text"}
              value={d[c.k]}
              maxLength={c.max}
              required={c.k === "nombre"}
              onChange={(e) => setD({ ...d, [c.k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="ms-acciones">
        <button className="ms-btn ms-pri" disabled={!cambiado || guardando}>
          {guardando ? "Guardando…" : "Guardar datos"}
        </button>
        {cambiado && (
          <button type="button" className="ms-btn" onClick={() => setD(inicial())}>
            Descartar
          </button>
        )}
        {ok && <span className="ms-ok-inline">Guardado</span>}
      </div>
    </form>
  );
}

/* ---------- ficha: usuarios de la empresa ---------- */

type UsuarioFicha = Ficha["usuarios"][number];

/** Contraseña recién puesta: se enseña una vez, con botón para copiar. */
function ClaveUnaVez({ usuario, clave, onCerrar }: { usuario: string; clave: string; onCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="ms-clave-nueva" role="status">
      <span>
        Usuario <code>{usuario}</code> · Contraseña <code>{clave}</code>
      </span>
      <small>Cópiala ahora: no se vuelve a mostrar.</small>
      <div className="ms-fila">
        <button
          type="button"
          className="ms-btn ms-mini-btn"
          onClick={() => {
            navigator.clipboard?.writeText(`Usuario: ${usuario}\nContraseña: ${clave}`);
            setCopiado(true);
          }}
        >
          {copiado ? "Copiado" : "Copiar"}
        </button>
        <button type="button" className="ms-btn ms-mini-btn" onClick={onCerrar}>
          Listo
        </button>
      </div>
    </div>
  );
}

function FilaUsuario({ empresaId, u, onCambio }: { empresaId: string; u: UsuarioFicha; onCambio: () => void }) {
  const [editando, setEditando] = useState(false);
  const [d, setD] = useState({ name: u.name, username: u.username, email: u.email ?? "", role: u.role });
  const [claveManual, setClaveManual] = useState("");
  const [verManual, setVerManual] = useState(false);
  const [nueva, setNueva] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const url = `/api/master/empresas/${empresaId}/usuarios/${u.id}`;

  async function enviar(body: Record<string, unknown>, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return null;
    setErr("");
    try {
      const r = await api<{ clave: string | null }>(url, { method: "PATCH", body: JSON.stringify(body) });
      onCambio();
      return r;
    } catch (x) {
      setErr((x as Error).message);
      return null;
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = { ...d };
    if (claveManual) body.clave = claveManual;
    const r = await enviar(body);
    if (r) {
      setEditando(false);
      setClaveManual("");
    }
  }

  async function generar() {
    const r = await enviar(
      { clave: "generar" },
      `¿Poner una contraseña nueva a ${u.username}? La actual dejará de funcionar y se cerrarán sus sesiones.`,
    );
    if (r?.clave) setNueva(r.clave);
  }

  async function borrar() {
    if (!window.confirm(`¿Borrar el usuario ${u.username}? No se puede deshacer; sus agentes quedan sin dueño, no se borran.`)) return;
    setErr("");
    try {
      await api(url, { method: "DELETE" });
      onCambio();
    } catch (x) {
      setErr((x as Error).message);
    }
  }

  return (
    <div className={`ms-usuario ${u.active ? "" : "inactivo"}`}>
      <div className="ms-usuario-cab">
        <div className="ms-usuario-id">
          <strong>{u.name}</strong>
          <small>
            <code>{u.username}</code>
            {u.email ? ` · ${u.email}` : ""}
          </small>
        </div>
        <span className="ms-estado neutro">{ROLES[u.role] ?? u.role}</span>
        {!u.active && <span className="ms-estado mal">desactivado</span>}
      </div>
      <small className="ms-usuario-meta">
        Último acceso: {fecha(u.lastLogin)} · Contraseña: guardada cifrada (no se puede ver; puedes poner una nueva)
      </small>
      {err && <p className="ms-err">{err}</p>}
      {nueva && <ClaveUnaVez usuario={u.username} clave={nueva} onCerrar={() => setNueva(null)} />}

      {editando ? (
        <form className="ms-usuario-form" onSubmit={guardar}>
          <div className="ms-campos">
            <label>
              Nombre
              <input value={d.name} maxLength={80} required onChange={(e) => setD({ ...d, name: e.target.value })} />
            </label>
            <label>
              Usuario
              <input
                value={d.username}
                required
                pattern="[A-Za-z0-9._-]{3,32}"
                autoComplete="off"
                onChange={(e) => setD({ ...d, username: e.target.value })}
              />
            </label>
            <label>
              Correo
              <input type="email" value={d.email} autoComplete="off" onChange={(e) => setD({ ...d, email: e.target.value })} />
            </label>
            <label>
              Rol
              <select value={d.role} onChange={(e) => setD({ ...d, role: e.target.value })}>
                {Object.entries(ROLES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="ms-campo-ancho">
              Contraseña nueva (opcional)
              <span className="ms-clave">
                <input
                  type={verManual ? "text" : "password"}
                  value={claveManual}
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Déjala vacía para no cambiarla"
                  onChange={(e) => setClaveManual(e.target.value)}
                />
                <button
                  type="button"
                  className="ms-ojo"
                  onClick={() => setVerManual((v) => !v)}
                  aria-label={verManual ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={verManual}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                    <circle cx="12" cy="12" r="3" />
                    {verManual && <path d="M3 3l18 18" />}
                  </svg>
                </button>
              </span>
            </label>
          </div>
          <div className="ms-acciones">
            <button className="ms-btn ms-pri">Guardar</button>
            <button
              type="button"
              className="ms-btn"
              onClick={() => {
                setEditando(false);
                setClaveManual("");
                setD({ name: u.name, username: u.username, email: u.email ?? "", role: u.role });
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="ms-acciones">
          <button className="ms-btn ms-mini-btn" onClick={() => setEditando(true)}>
            Editar
          </button>
          <button className="ms-btn ms-mini-btn" onClick={generar}>
            Nueva contraseña
          </button>
          <button
            className="ms-btn ms-mini-btn"
            onClick={() =>
              enviar(
                { active: !u.active },
                u.active ? `¿Desactivar a ${u.username}? No podrá entrar, pero se conserva todo.` : undefined,
              )
            }
          >
            {u.active ? "Desactivar" : "Activar"}
          </button>
          <button className="ms-btn ms-mini-btn ms-peligro" onClick={borrar}>
            Borrar
          </button>
        </div>
      )}
    </div>
  );
}

function UsuariosEmpresa({ empresaId, usuarios, onCambio }: { empresaId: string; usuarios: UsuarioFicha[]; onCambio: () => void }) {
  const vacio = { name: "", username: "", email: "", role: "admin", password: "" };
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState(vacio);
  const [err, setErr] = useState("");
  const [nueva, setNueva] = useState<{ usuario: string; clave: string } | null>(null);

  async function crear(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const r = await api<{ usuario: string; clave: string | null }>(`/api/master/empresas/${empresaId}/usuarios`, {
        method: "POST",
        body: JSON.stringify(d),
      });
      if (r.clave) setNueva({ usuario: r.usuario, clave: r.clave });
      setD(vacio);
      setAbierto(false);
      onCambio();
    } catch (x) {
      setErr((x as Error).message);
    }
  }

  return (
    <section className="ms-sec">
      <div className="ms-card-h">
        <h4>Usuarios ({usuarios.length})</h4>
        {!abierto && (
          <button className="ms-btn ms-mini-btn" onClick={() => setAbierto(true)}>
            + Añadir usuario
          </button>
        )}
      </div>
      {nueva && <ClaveUnaVez usuario={nueva.usuario} clave={nueva.clave} onCerrar={() => setNueva(null)} />}
      {abierto && (
        <form className="ms-usuario ms-usuario-form" onSubmit={crear}>
          {err && <p className="ms-err">{err}</p>}
          <div className="ms-campos">
            <label>
              Nombre
              <input value={d.name} maxLength={80} required onChange={(e) => setD({ ...d, name: e.target.value })} />
            </label>
            <label>
              Usuario
              <input
                value={d.username}
                required
                pattern="[A-Za-z0-9._-]{3,32}"
                placeholder="ej. ana.gomez"
                autoComplete="off"
                onChange={(e) => setD({ ...d, username: e.target.value })}
              />
            </label>
            <label>
              Correo (opcional)
              <input type="email" value={d.email} autoComplete="off" onChange={(e) => setD({ ...d, email: e.target.value })} />
            </label>
            <label>
              Rol
              <select value={d.role} onChange={(e) => setD({ ...d, role: e.target.value })}>
                {Object.entries(ROLES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="ms-campo-ancho">
              Contraseña (opcional)
              <input
                type="text"
                value={d.password}
                minLength={8}
                autoComplete="new-password"
                placeholder="Vacía = se genera una y te la muestro una vez"
                onChange={(e) => setD({ ...d, password: e.target.value })}
              />
            </label>
          </div>
          <div className="ms-acciones">
            <button className="ms-btn ms-pri">Crear usuario</button>
            <button type="button" className="ms-btn" onClick={() => { setAbierto(false); setErr(""); }}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      <div className="ms-usuarios">
        {usuarios.map((u) => (
          <FilaUsuario key={u.id} empresaId={empresaId} u={u} onCambio={onCambio} />
        ))}
      </div>
    </section>
  );
}

/* ---------- ficha de empresa ---------- */

function FichaEmpresa({
  id,
  planes,
  onCerrar,
  onCambio,
}: {
  id: string;
  planes: Plan[];
  onCerrar: () => void;
  onCambio: () => void;
}) {
  const [f, setF] = useState<Ficha | null>(null);
  const [err, setErr] = useState("");

  const cargar = useCallback(() => {
    api<Ficha>(`/api/master/empresas/${id}`).then(setF).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(cargar, [cargar]);

  // Al cerrar, la ficha sale deslizándose a la derecha antes de desmontarse.
  const [saliendo, setSaliendo] = useState(false);
  const cerrar = useCallback(() => {
    setSaliendo(true);
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(onCerrar, reducido ? 0 : 320);
  }, [onCerrar]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", esc);
    // Mientras la ficha está abierta, la página de detrás no se desplaza.
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = antes;
    };
  }, [cerrar]);

  async function cambiar(body: Record<string, unknown>, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return false;
    setErr("");
    try {
      await api(`/api/master/empresas/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      cargar();
      onCambio();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  }

  const maxCosto = f ? Math.max(0.0001, ...f.meses.map((m) => m.costo)) : 1;

  return (
    <div className={`ms-panel-fondo ${saliendo ? "saliendo" : ""}`} onClick={cerrar}>
      <aside className="ms-panel" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} aria-label="Ficha de empresa">
        <button className="ms-x" onClick={cerrar} aria-label="Cerrar">
          ×
        </button>
        {!f ? (
          <p className="ms-vacio">{err || "Cargando…"}</p>
        ) : (
          <>
            <div className="ms-panel-h">
              <h2>{f.empresa.nombre}</h2>
              <div className="ms-fila">
                <Estado valor={f.empresa.estado} />
                {f.empresa.principal && <span className="ms-estado neutro">tu empresa</span>}
                <small>Alta: {fecha(f.empresa.creada)}</small>
              </div>
            </div>

            {err && <p className="ms-err">{err}</p>}

            <section className="ms-sec">
              <h4>Plan y suscripción</h4>
              <div className="ms-controles">
                <label>
                  Plan
                  <select
                    value={f.suscripcion?.plan.id ?? ""}
                    onChange={(e) => cambiar({ planId: e.target.value })}
                  >
                    {!f.suscripcion && <option value="">Sin plan</option>}
                    {planes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} · {dinero(p.precioMensual, p.moneda)}/mes
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Suscripción
                  <select
                    value={f.suscripcion?.estado ?? ""}
                    disabled={!f.suscripcion}
                    onChange={(e) => cambiar({ suscripcion: e.target.value })}
                  >
                    <option value="prueba">Prueba</option>
                    <option value="activa">Activa (se factura)</option>
                    <option value="vencida">Vencida</option>
                    <option value="cancelada">Cancelada</option>
                  </select>
                </label>
              </div>
              {f.suscripcion?.pruebaHasta && f.suscripcion.estado === "prueba" && (
                <small className="ms-nota">Prueba hasta el {fecha(f.suscripcion.pruebaHasta)}.</small>
              )}
              {!f.empresa.principal && (
                <div className="ms-acciones">
                  {f.empresa.estado === "activa" ? (
                    <button
                      className="ms-btn ms-peligro"
                      onClick={() =>
                        cambiar(
                          { estado: "suspendida" },
                          `¿Suspender ${f.empresa.nombre}? Nadie de esa empresa podrá entrar y sus agentes dejarán de responder. No se borra nada.`,
                        )
                      }
                    >
                      Suspender empresa
                    </button>
                  ) : (
                    <button className="ms-btn ms-pri" onClick={() => cambiar({ estado: "activa" })}>
                      Reactivar empresa
                    </button>
                  )}
                </div>
              )}
            </section>

            <DatosEmpresa empresa={f.empresa} onGuardar={(datos) => cambiar({ datos })} />

            <UsuariosEmpresa empresaId={f.empresa.id} usuarios={f.usuarios} onCambio={() => { cargar(); onCambio(); }} />

            <section className="ms-sec">
              <h4>Consumo de IA · últimos 6 meses</h4>
              <table className="ms-tabla compacta">
                <thead>
                  <tr>
                    <th>Mes</th>
                    <th className="num">Mensajes</th>
                    <th className="num">Tokens</th>
                    <th className="num">Coste IA</th>
                  </tr>
                </thead>
                <tbody>
                  {f.meses.map((m) => (
                    <tr key={m.mes}>
                      <td>{mesLargo(m.mes)}</td>
                      <td className="num">{num(m.mensajes)}</td>
                      <td className="num">{num(m.tokens)}</td>
                      <td className="num">
                        <span className="ms-mini" style={{ width: `${(m.costo / maxCosto) * 60}px` }} />
                        {dinero(m.costo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="ms-sec">
              <h4>Agentes ({f.agentes.length})</h4>
              {f.agentes.length === 0 ? (
                <p className="ms-vacio">Todavía no ha creado agentes.</p>
              ) : (
                <table className="ms-tabla compacta">
                  <thead>
                    <tr>
                      <th>Agente</th>
                      <th>Modelo</th>
                      <th>Estado</th>
                      <th className="num">Mensajes mes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.agentes.map((a) => (
                      <tr key={a.id}>
                        <td>
                          {a.name}
                          <small>{a.slug}</small>
                        </td>
                        <td>
                          <small>{a.model}</small>
                        </td>
                        <td>
                          <Estado valor={a.active ? "activa" : "apagado"} />
                        </td>
                        <td className="num">{num(a.mensajesMes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>


            <section className="ms-sec">
              <h4>Facturas</h4>
              {f.facturas.length === 0 ? (
                <p className="ms-vacio">Sin facturas todavía.</p>
              ) : (
                <TablaFacturas facturas={f.facturas} onCambio={() => { cargar(); onCambio(); }} compacta />
              )}
            </section>
          </>
        )}
      </aside>
    </div>
  );
}

/* ---------- facturas ---------- */

function TablaFacturas({
  facturas,
  onCambio,
  compacta,
}: {
  facturas: Factura[];
  onCambio: () => void;
  compacta?: boolean;
}) {
  const [err, setErr] = useState("");
  async function marcar(f: Factura, estado: string) {
    if (estado === "anulada" && !window.confirm(`¿Anular la factura ${f.numero}?`)) return;
    setErr("");
    try {
      await api(`/api/master/facturas/${f.id}`, { method: "PATCH", body: JSON.stringify({ estado }) });
      onCambio();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <>
      {err && <p className="ms-err">{err}</p>}
      <div className="ms-scroll">
        <table className={`ms-tabla ${compacta ? "compacta" : ""}`}>
          <thead>
            <tr>
              <th>Factura</th>
              {!compacta && <th>Empresa</th>}
              <th>Periodo</th>
              <th className="num">Plan</th>
              <th className="num">Consumo</th>
              <th className="num">Total</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {facturas.map((f) => (
              <tr key={f.id}>
                <td>
                  <code>{f.numero}</code>
                  <small>{f.planNombre}</small>
                </td>
                {!compacta && <td>{f.empresa?.nombre ?? "—"}</td>}
                <td>{mesLargo(f.periodo)}</td>
                <td className="num">{dinero(f.montoPlan, f.moneda)}</td>
                <td className="num">{dinero(f.montoConsumo, f.moneda)}</td>
                <td className="num">
                  <b>{dinero(f.total, f.moneda)}</b>
                </td>
                <td>
                  <Estado valor={f.estado} />
                  {f.pagadaEn && <small>{fecha(f.pagadaEn)}</small>}
                </td>
                <td className="ms-celda-acc">
                  {f.estado === "pendiente" && (
                    <>
                      <button className="ms-btn ms-mini-btn ms-pri" onClick={() => marcar(f, "pagada")}>
                        Marcar pagada
                      </button>
                      <button className="ms-btn ms-mini-btn" onClick={() => marcar(f, "anulada")}>
                        Anular
                      </button>
                    </>
                  )}
                  {f.estado !== "pendiente" && (
                    <button className="ms-btn ms-mini-btn" onClick={() => marcar(f, "pendiente")}>
                      Volver a pendiente
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Facturacion({ onCambio }: { onCambio: () => void }) {
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [estado, setEstado] = useState("");
  const anterior = useMemo(() => {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  }, []);
  const [periodo, setPeriodo] = useState(anterior);
  const [msg, setMsg] = useState("");

  const cargar = useCallback(() => {
    api<{ facturas: Factura[] }>(`/api/master/facturas${estado ? `?estado=${estado}` : ""}`)
      .then((d) => setFacturas(d.facturas))
      .catch((e) => setMsg(e.message));
  }, [estado]);
  useEffect(cargar, [cargar]);

  async function generar() {
    setMsg("");
    try {
      const r = await api<{ creadas: number }>("/api/master/facturas/generar", {
        method: "POST",
        body: JSON.stringify({ periodo }),
      });
      setMsg(
        r.creadas
          ? `Se generaron ${r.creadas} facturas de ${mesLargo(periodo)}.`
          : `No había facturas nuevas que generar para ${mesLargo(periodo)}.`,
      );
      cargar();
      onCambio();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div className="ms-card">
      <div className="ms-card-h">
        <h3>Facturación</h3>
        <div className="ms-fila">
          <select value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Filtrar por estado">
            <option value="">Todas</option>
            <option value="pendiente">Pendientes</option>
            <option value="pagada">Pagadas</option>
            <option value="anulada">Anuladas</option>
          </select>
          <input type="month" value={periodo} max={anterior} onChange={(e) => setPeriodo(e.target.value)} aria-label="Mes a facturar" />
          <button className="ms-btn ms-pri" onClick={generar}>
            Generar facturas del mes
          </button>
        </div>
      </div>
      <p className="ms-nota">
        Se factura a las empresas con suscripción <b>activa</b> o <b>vencida</b>: precio del plan + consumo de IA
        (si el plan tiene recargo). Las que siguen en prueba y tu empresa no se facturan. Generar dos veces no
        duplica nada.
      </p>
      {msg && <p className="ms-ok">{msg}</p>}
      {facturas.length === 0 ? (
        <p className="ms-vacio">No hay facturas {estado ? `en estado «${estado}»` : "todavía"}.</p>
      ) : (
        <TablaFacturas facturas={facturas} onCambio={() => { cargar(); onCambio(); }} />
      )}
    </div>
  );
}

/* ---------- planes ---------- */

function Planes({ planes, onCambio }: { planes: Plan[]; onCambio: () => void }) {
  const [edit, setEdit] = useState<Record<string, Partial<Plan>>>({});
  const [nuevo, setNuevo] = useState({ codigo: "", nombre: "", precioMensual: 0, moneda: "USD", maxAgentes: 0, maxMensajesMes: 0, recargoConsumo: 0 });
  const [err, setErr] = useState("");

  const val = (p: Plan, k: keyof Plan) => (edit[p.id]?.[k] ?? p[k]) as string | number | boolean;
  const poner = (p: Plan, k: keyof Plan, v: unknown) =>
    setEdit((e) => ({ ...e, [p.id]: { ...e[p.id], [k]: v } }));

  async function guardar(p: Plan) {
    setErr("");
    try {
      const cambios: Record<string, unknown> = { ...(edit[p.id] ?? {}) };
      // Las funciones viajan como lista; aquí se editan como el texto guardado.
      if (typeof cambios.funciones === "string") cambios.funciones = leerFunciones(cambios.funciones);
      await api(`/api/master/planes/${p.id}`, { method: "PATCH", body: JSON.stringify(cambios) });
      setEdit((e) => {
        const c = { ...e };
        delete c[p.id];
        return c;
      });
      onCambio();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await api("/api/master/planes", { method: "POST", body: JSON.stringify(nuevo) });
      setNuevo({ codigo: "", nombre: "", precioMensual: 0, moneda: "USD", maxAgentes: 0, maxMensajesMes: 0, recargoConsumo: 0 });
      onCambio();
    } catch (x) {
      setErr((x as Error).message);
    }
  }

  return (
    <div className="ms-card">
      <div className="ms-card-h">
        <h3>Planes</h3>
        <small>0 = sin límite. Recargo = el consumo de IA se cobra aparte multiplicado por este factor (0 = incluido).</small>
      </div>
      {err && <p className="ms-err">{err}</p>}
      <div className="ms-scroll">
        <table className="ms-tabla ms-planes">
          <thead>
            <tr>
              <th>Plan</th>
              <th className="num">Precio/mes</th>
              <th>Moneda</th>
              <th className="num">Agentes</th>
              <th className="num">Mensajes/mes</th>
              <th className="num">Recargo IA</th>
              <th>Activo</th>
              <th>Incluye</th>
              <th className="num">Empresas</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {planes.map((p) => (
              <tr key={p.id}>
                <td>
                  <input value={String(val(p, "nombre"))} onChange={(e) => poner(p, "nombre", e.target.value)} aria-label="Nombre" />
                  <small>{p.codigo}</small>
                </td>
                <td className="num">
                  <input type="number" min={0} step="0.01" value={Number(val(p, "precioMensual"))} onChange={(e) => poner(p, "precioMensual", Number(e.target.value))} aria-label="Precio" />
                </td>
                <td>
                  <input className="ms-moneda" value={String(val(p, "moneda"))} onChange={(e) => poner(p, "moneda", e.target.value)} aria-label="Moneda" />
                </td>
                <td className="num">
                  <input type="number" min={0} value={Number(val(p, "maxAgentes"))} onChange={(e) => poner(p, "maxAgentes", Number(e.target.value))} aria-label="Máximo de agentes" />
                </td>
                <td className="num">
                  <input type="number" min={0} value={Number(val(p, "maxMensajesMes"))} onChange={(e) => poner(p, "maxMensajesMes", Number(e.target.value))} aria-label="Mensajes al mes" />
                </td>
                <td className="num">
                  <input type="number" min={0} step="0.1" value={Number(val(p, "recargoConsumo"))} onChange={(e) => poner(p, "recargoConsumo", Number(e.target.value))} aria-label="Recargo de consumo" />
                </td>
                <td>
                  <input type="checkbox" checked={Boolean(val(p, "activo"))} onChange={(e) => poner(p, "activo", e.target.checked)} aria-label="Activo" />
                </td>
                <td>
                  {/* Lo básico (chat, widget, historial, panel) va en todos. */}
                  <div className="ms-funciones">
                    {FUNCIONES.map((f) => {
                      const actuales = leerFunciones(String(val(p, "funciones") ?? ""));
                      const on = actuales.includes(f.id);
                      return (
                        <label key={f.id} className={on ? "on" : ""}>
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() =>
                              poner(
                                p,
                                "funciones",
                                guardarFunciones(on ? actuales.filter((x: Funcion) => x !== f.id) : [...actuales, f.id]),
                              )
                            }
                          />
                          {f.nombre}
                        </label>
                      );
                    })}
                  </div>
                </td>
                <td className="num">{p._count?.suscripciones ?? 0}</td>
                <td>
                  {edit[p.id] && (
                    <button className="ms-btn ms-mini-btn ms-pri" onClick={() => guardar(p)}>
                      Guardar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form className="ms-nuevo-plan" onSubmit={crear}>
        <h4>Nuevo plan</h4>
        <input placeholder="código (ej. pro-anual)" value={nuevo.codigo} onChange={(e) => setNuevo({ ...nuevo, codigo: e.target.value })} required />
        <input placeholder="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required />
        <input type="number" min={0} step="0.01" placeholder="Precio" value={nuevo.precioMensual} onChange={(e) => setNuevo({ ...nuevo, precioMensual: Number(e.target.value) })} aria-label="Precio" />
        <input className="ms-moneda" value={nuevo.moneda} onChange={(e) => setNuevo({ ...nuevo, moneda: e.target.value })} aria-label="Moneda" />
        <input type="number" min={0} placeholder="Agentes" value={nuevo.maxAgentes} onChange={(e) => setNuevo({ ...nuevo, maxAgentes: Number(e.target.value) })} aria-label="Agentes" />
        <button className="ms-btn ms-pri">Crear plan</button>
      </form>
    </div>
  );
}

/* ---------- empresa de demostración ---------- */

/**
 * Crea o restablece la empresa demo (para enseñar la plataforma a clientes).
 * Es una empresa normal y aislada, sin poder sobre la plataforma. La
 * contraseña nueva se muestra solo aquí, una vez.
 */
function EmpresaDemo({ onLista }: { onLista: () => void }) {
  const [estado, setEstado] = useState<"" | "enviando">("");
  const [err, setErr] = useState("");
  const [r, setR] = useState<{ empresa: string; usuario: string; clave: string; creada: boolean } | null>(null);
  const [copiado, setCopiado] = useState(false);

  async function preparar() {
    if (!confirm("¿Preparar la empresa demo? Si ya existe, se le pondrá una contraseña nueva.")) return;
    setErr("");
    setEstado("enviando");
    try {
      setR(await api<{ empresa: string; usuario: string; clave: string; creada: boolean }>("/api/master/empresas/demo", { method: "POST" }));
      setCopiado(false);
      onLista();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setEstado("");
    }
  }

  return (
    <>
      <button className="ms-btn" onClick={preparar} disabled={estado === "enviando"}>
        {estado === "enviando" ? "Preparando…" : "Empresa demo"}
      </button>
      {err && <p className="ms-err">{err}</p>}
      {r && (
        <div className="ms-demo-cred" role="dialog" aria-label="Acceso a la empresa demo">
          <strong>{r.creada ? "Empresa demo creada" : "Empresa demo restablecida"}: {r.empresa}</strong>
          <span>
            Usuario <code>{r.usuario}</code> · Contraseña <code>{r.clave}</code>
          </span>
          <small>Cópiala ahora: no se vuelve a mostrar. Si la pierdes, pulsa otra vez "Empresa demo".</small>
          <div className="ms-fila">
            <button
              className="ms-btn ms-mini-btn"
              onClick={() => {
                navigator.clipboard?.writeText(`Usuario: ${r.usuario}
Contraseña: ${r.clave}`);
                setCopiado(true);
              }}
            >
              {copiado ? "Copiado" : "Copiar"}
            </button>
            <button className="ms-btn ms-mini-btn" onClick={() => setR(null)}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- alta de empresa ---------- */

/**
 * Las empresas nuevas solo se crean aquí (no hay registro público). Se crea
 * la empresa con su propietario; él entra con ese usuario y contraseña, y el
 * usuario es único en toda la plataforma, así que con él se sabe su empresa.
 */
function NuevaEmpresa({ planes, onCreada, onCerrar }: { planes: Plan[]; onCreada: (id: string) => void; onCerrar: () => void }) {
  const vacio = { empresa: "", nombre: "", username: "", email: "", password: "", planId: "" };
  const [f, setF] = useState(vacio);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [enviando, setEnviando] = useState(false);
  const poner = (k: keyof typeof vacio) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function crear(e: FormEvent) {
    e.preventDefault();
    setErr("");
    setOk("");
    setEnviando(true);
    try {
      const r = await api<{ id: string; nombre: string; usuario: string }>("/api/master/empresas", {
        method: "POST",
        body: JSON.stringify(f),
      });
      setOk(`Empresa "${r.nombre}" creada. Su propietario entra con el usuario "${r.usuario}" y la contraseña que escribiste.`);
      setF(vacio);
      onCreada(r.id);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="ms-nueva-empresa" onSubmit={crear}>
      <div className="ms-card-h">
        <h3>Nueva empresa</h3>
        <button type="button" className="ms-btn ms-mini-btn" onClick={onCerrar}>
          Cerrar
        </button>
      </div>
      {err && <p className="ms-err">{err}</p>}
      {ok && <p className="ms-ok">{ok}</p>}
      <div className="ms-campos">
        <label>
          Empresa
          <input value={f.empresa} onChange={poner("empresa")} required maxLength={120} placeholder="Nombre de la empresa" />
        </label>
        <label>
          Propietario
          <input value={f.nombre} onChange={poner("nombre")} required maxLength={80} placeholder="Nombre y apellido" />
        </label>
        <label>
          Usuario
          <input value={f.username} onChange={poner("username")} required pattern="[A-Za-z0-9._-]{3,32}" placeholder="ej. ana.gomez" autoComplete="off" />
        </label>
        <label>
          Correo (opcional)
          <input type="email" value={f.email} onChange={poner("email")} placeholder="correo@empresa.com" autoComplete="off" />
        </label>
        <label>
          Contraseña inicial
          <input type="text" value={f.password} onChange={poner("password")} required minLength={8} placeholder="Mínimo 8 caracteres" autoComplete="new-password" />
        </label>
        <label>
          Plan
          <select value={f.planId} onChange={poner("planId")}>
            <option value="">Prueba gratis (14 días)</option>
            {planes
              .filter((p) => p.activo && p.codigo !== "prueba")
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} — {p.maxAgentes ? `${p.maxAgentes} agentes` : "agentes ilimitados"}
                </option>
              ))}
          </select>
        </label>
      </div>
      <p className="ms-nota">Pásale al propietario su usuario y contraseña; podrá cambiarla e invitar a su equipo desde Configuración → Usuarios.</p>
      <button className="ms-btn ms-pri" disabled={enviando}>
        {enviando ? "Creando…" : "Crear empresa"}
      </button>
    </form>
  );
}

/* ---------- página ---------- */

type Pestana = "resumen" | "empresas" | "facturacion" | "planes";

export default function MasterPage() {
  const [sesion, setSesion] = useState<{ ok: boolean; configurado: boolean } | null>(null);
  const [datos, setDatos] = useState<{ resumen: Resumen; empresas: FilaEmpresa[] } | null>(null);
  const [planes, setPlanes] = useState<Plan[]>([]);
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [buscar, setBuscar] = useState("");
  const [filtro, setFiltro] = useState("");
  const [err, setErr] = useState("");
  const [creando, setCreando] = useState(false);

  const cargar = useCallback(async () => {
    setErr("");
    try {
      const [d, p] = await Promise.all([
        api<{ resumen: Resumen; empresas: FilaEmpresa[] }>("/api/master/resumen"),
        api<{ planes: Plan[] }>("/api/master/planes"),
      ]);
      setDatos(d);
      setPlanes(p.planes);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);

  const comprobar = useCallback(() => {
    api<{ ok: boolean; configurado: boolean }>("/api/master/sesion")
      .then((s) => {
        setSesion(s);
        if (s.ok) cargar();
      })
      .catch(() => setSesion({ ok: false, configurado: false }));
  }, [cargar]);
  useEffect(comprobar, [comprobar]);

  async function salir() {
    await fetch("/api/master/sesion", { method: "DELETE" });
    setDatos(null);
    setSesion((s) => (s ? { ...s, ok: false } : s));
  }

  const empresas = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return (datos?.empresas ?? []).filter((e) => {
      if (filtro === "prueba" && e.suscripcion !== "prueba") return false;
      if (filtro === "suspendida" && e.estado !== "suspendida") return false;
      if (filtro === "deuda" && e.pendiente <= 0) return false;
      if (!q) return true;
      return [e.nombre, e.propietario?.nombre, e.propietario?.usuario, e.propietario?.email, e.plan?.nombre]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q));
    });
  }, [datos, buscar, filtro]);

  if (!sesion) return <div className="ms-cargando">Cargando…</div>;
  if (!sesion.ok) return <Acceso configurado={sesion.configurado} onDentro={comprobar} />;

  const r = datos?.resumen;
  const topConsumo = [...(datos?.empresas ?? [])].sort((a, b) => b.mes.costo - a.mes.costo).slice(0, 5);

  return (
    <div className="ms">
      <header className="ms-top">
        <div className="ms-logo">
          <Logo size={24} />
          <span>
            Bi-<strong>Agents</strong>
          </span>
          <em>Master</em>
        </div>
        <nav className="ms-tabs" aria-label="Secciones">
          {(
            [
              ["resumen", "Resumen"],
              ["empresas", "Empresas"],
              ["facturacion", "Facturación"],
              ["planes", "Planes"],
            ] as [Pestana, string][]
          ).map(([k, t]) => (
            <button key={k} className={pestana === k ? "activa" : ""} onClick={() => setPestana(k)}>
              {t}
            </button>
          ))}
        </nav>
        <div className="ms-fila">
          <button className="ms-btn" onClick={cargar} title="Actualizar datos">
            Actualizar
          </button>
          <button className="ms-btn" onClick={salir}>
            Salir
          </button>
        </div>
      </header>

      <main className="ms-main">
        {err && <p className="ms-err">{err}</p>}
        {!r ? (
          <p className="ms-vacio">Cargando datos…</p>
        ) : (
          <>
            {pestana === "resumen" && (
              <>
                <div className="ms-tiles">
                  <Tile t="Empresas clientes" v={num(r.empresas)} d={`${num(r.activas)} activas · ${num(r.suspendidas)} suspendidas`} />
                  <Tile t="Nuevas (30 días)" v={num(r.nuevas30d)} d={`${num(r.enPrueba)} en prueba`} />
                  <Tile t="Ingreso mensual (MRR)" v={dinero(r.mrr)} d="Planes de pago activos" />
                  <Tile t="Pendiente de cobro" v={dinero(r.pendienteCobro)} d={`${num(r.facturasPendientes)} facturas`} />
                  <Tile t="Agentes" v={num(r.agentes)} d={`${num(r.agentesActivos)} encendidos`} />
                  <Tile t="Mensajes este mes" v={num(r.mensajesMes)} d={`${num(r.tokensMes)} tokens`} />
                  <Tile t="Coste IA este mes" v={dinero(r.costoMes)} d="Estimado con el catálogo de precios" />
                  <Tile t="Cobrado este año" v={dinero(r.cobradoAnio)} d="Facturas pagadas" />
                </div>
                <div className="ms-dos">
                  <Altas datos={r.altas} />
                  <div className="ms-card">
                    <div className="ms-card-h">
                      <h3>Mayor consumo este mes</h3>
                    </div>
                    {topConsumo.every((e) => e.mes.mensajes === 0) ? (
                      <p className="ms-vacio">Sin consumo este mes todavía.</p>
                    ) : (
                      <table className="ms-tabla compacta">
                        <tbody>
                          {topConsumo.map((e) => (
                            <tr key={e.id} className="clic" onClick={() => setAbierta(e.id)}>
                              <td>{e.nombre}</td>
                              <td className="num">{num(e.mes.mensajes)} msj</td>
                              <td className="num">
                                <b>{dinero(e.mes.costo)}</b>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </>
            )}

            {pestana === "empresas" && (
              <div className="ms-card">
                <div className="ms-card-h">
                  <h3>Empresas registradas ({datos!.empresas.length})</h3>
                  <div className="ms-fila">
                    <input
                      type="search"
                      placeholder="Buscar empresa, propietario, plan…"
                      value={buscar}
                      onChange={(e) => setBuscar(e.target.value)}
                      aria-label="Buscar"
                    />
                    <select value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar">
                      <option value="">Todas</option>
                      <option value="prueba">En prueba</option>
                      <option value="suspendida">Suspendidas</option>
                      <option value="deuda">Con facturas pendientes</option>
                    </select>
                    <EmpresaDemo onLista={() => cargar()} />
                    {!creando && (
                      <button className="ms-btn ms-pri" onClick={() => setCreando(true)}>
                        + Nueva empresa
                      </button>
                    )}
                  </div>
                </div>
                {creando && <NuevaEmpresa planes={planes} onCreada={() => cargar()} onCerrar={() => setCreando(false)} />}
                <div className="ms-scroll">
                  <table className="ms-tabla">
                    <thead>
                      <tr>
                        <th>Empresa</th>
                        <th>Plan</th>
                        <th className="num">Agentes</th>
                        <th className="num">Usuarios</th>
                        <th className="num">Mensajes mes</th>
                        <th className="num">Coste IA mes</th>
                        <th className="num">Pendiente</th>
                        <th>Último acceso</th>
                      </tr>
                    </thead>
                    <tbody>
                      {empresas.map((e) => (
                        <tr key={e.id} className="clic" onClick={() => setAbierta(e.id)}>
                          <td>
                            <b>{e.nombre}</b>
                            {e.principal && <span className="ms-estado neutro">tu empresa</span>}
                            <small>
                              {e.propietario ? `${e.propietario.nombre} · ${e.propietario.email ?? e.propietario.usuario}` : "Sin usuarios"}
                              {" · "}alta {fecha(e.creada)}
                            </small>
                          </td>
                          <td>
                            {e.plan?.nombre ?? "—"} <Estado valor={e.suscripcion} />
                            {e.estado !== "activa" && <Estado valor={e.estado} />}
                          </td>
                          <td className="num">
                            {num(e.agentes.activos)}/{num(e.agentes.total)}
                            {e.plan && e.plan.maxAgentes > 0 && <small>máx {e.plan.maxAgentes}</small>}
                          </td>
                          <td className="num">{num(e.usuarios)}</td>
                          <td className="num">{num(e.mes.mensajes)}</td>
                          <td className="num">{dinero(e.mes.costo)}</td>
                          <td className="num">{e.pendiente > 0 ? <b className="ms-deuda">{dinero(e.pendiente, e.plan?.moneda)}</b> : "—"}</td>
                          <td>{fecha(e.ultimoAcceso)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {empresas.length === 0 && <p className="ms-vacio">Ninguna empresa coincide.</p>}
                </div>
              </div>
            )}

            {pestana === "facturacion" && <Facturacion onCambio={cargar} />}
            {pestana === "planes" && <Planes planes={planes} onCambio={cargar} />}
          </>
        )}
      </main>

      {abierta && <FichaEmpresa id={abierta} planes={planes} onCerrar={() => setAbierta(null)} onCambio={cargar} />}
    </div>
  );
}
