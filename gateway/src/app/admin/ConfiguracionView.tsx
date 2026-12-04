"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FueraDePlan, usePlan } from "./AppDashboard";

/** Fila tal y como la devuelve GET /api/admin/users. */
type UsuarioRow = {
  id: string;
  username: string;
  name: string;
  email: string | null;
  role: string;
  active: boolean;
  lastLogin: string | null;
};

const ROL_LABEL: Record<string, string> = {
  owner: "Propietario (Owner)",
  admin: "Administrador",
  viewer: "Auditor / Operador",
};

function fecha(iso: string | null): string {
  if (!iso) return "Nunca";
  return new Date(iso).toLocaleString("es", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type TabType =
  | "usuarios"
  | "roles"
  | "empresa"
  | "consumo"
  | "gateway"
  | "notificaciones";

/**
 * Las pestañas, con su icono.
 *
 * Van en SVG de trazo y no en emoji: un emoji lo dibuja el sistema operativo,
 * así que cambia de forma y de color en cada equipo y nunca combina con el
 * texto. Estos heredan el color de la pestaña, que es lo que hace que se vean
 * apagados cuando no están activos.
 */
const TABS: { id: TabType; label: string; icono: React.ReactNode }[] = [
  {
    id: "usuarios",
    label: "Usuarios",
    icono: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
  },
  {
    id: "roles",
    label: "Roles y permisos",
    icono: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  },
  {
    id: "empresa",
    label: "Empresa",
    icono: (
      <>
        <path d="M3 21h18" />
        <path d="M5 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16" />
        <path d="M16 8h3a2 2 0 0 1 2 2v11" />
        <path d="M9 7h2M9 11h2M9 15h2" />
      </>
    ),
  },
  {
    id: "consumo",
    label: "Consumo",
    icono: (
      <>
        <path d="M3 3v18h18" />
        <path d="M7 15l4-4 3 3 5-6" />
      </>
    ),
  },
  {
    id: "gateway",
    label: "Parámetros del gateway",
    icono: <path d="M13 2 3 14h8l-1 8 10-12h-8l1-8z" />,
  },
  {
    id: "notificaciones",
    label: "Notificaciones y webhooks",
    icono: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </>
    ),
  },
];

/** Envoltura de los iconos de la columna de acciones, para no repetir el SVG. */
function IconoAccion({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

/** Qué puede hacer cada rol. Es la referencia que aplica `verificarAcceso`. */
const ROLES = [
  {
    id: "owner",
    nombre: "Propietario",
    descripcion:
      "Control total. El único que cambia roles, desactiva usuarios y los borra.",
    color: "#a855f7",
    permisos: ["Agentes", "Usuarios", "Facturación", "Claves y secretos", "Auditoría"],
  },
  {
    id: "admin",
    nombre: "Administrador",
    descripcion:
      "Gestiona agentes y puede dar de alta usuarios, propietarios incluidos. No cambia roles ni borra.",
    color: "#3b82f6",
    permisos: ["Agentes", "Usuarios", "Claves y secretos", "Auditoría"],
  },
  {
    id: "viewer",
    nombre: "Auditor / Operador",
    descripcion: "Solo lectura: consulta agentes, conversaciones y registros.",
    color: "#64748b",
    permisos: ["Auditoría"],
  },
];

/** Todos los permisos que se cruzan con los roles en la tabla. */
const PERMISOS = ["Agentes", "Usuarios", "Facturación", "Claves y secretos", "Auditoría"];

/** Una cifra de la pestaña de consumo. */
function ConsumoDato({
  etiqueta,
  valor,
  pie,
}: {
  etiqueta: string;
  valor: string;
  pie: string;
}) {
  return (
    <div className="config-consumo-dato">
      <span className="config-consumo-etiqueta">{etiqueta}</span>
      <strong className="config-consumo-valor">{valor}</strong>
      <span className="config-consumo-pie">{pie}</span>
    </div>
  );
}

export function ConfiguracionView() {
  const [activeTab, setActiveTab] = useState<TabType>("usuarios");
  const plan = usePlan();
  const [savedMsg, setSavedMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  /** Contraseña recién puesta a alguien del equipo: se enseña una sola vez. */
  const [claveNueva, setClaveNueva] = useState<{ usuario: string; clave: string; copiada: boolean } | null>(null);

  // Datos de la empresa. Se llenan desde /api/admin/empresa.
  const [empresa, setEmpresa] = useState({
    nombre: "",
    nit: "",
    email: "",
    telefono: "",
    direccion: "",
    web: "",
  });
  const [guardandoEmpresa, setGuardandoEmpresa] = useState(false);

  // Usuarios reales de la base.
  const [usuarios, setUsuarios] = useState<UsuarioRow[]>([]);
  const [yo, setYo] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [creandoUsuario, setCreandoUsuario] = useState(false);
  const [nuevo, setNuevo] = useState({
    username: "",
    name: "",
    email: "",
    password: "",
    role: "admin",
  });

  // Parámetros del Gateway. Se llenan desde /api/admin/gateway.
  const [gatewayParams, setGatewayParams] = useState({
    defaultProvider: "anthropic",
    defaultModel: "",
    defaultRateLimit: 30,
    sessionHours: 8,
    auditRetentionDays: 90,
    avisoCostoMensual: 0,
  });
  const [guardandoGateway, setGuardandoGateway] = useState(false);

  /** Consumo real, para la pestaña que antes enseñaba planes inventados. */
  const [consumo, setConsumo] = useState<{
    agentes: number;
    activos: number;
    conversaciones: number;
    mensajes: number;
    tokens: number;
    costo: number;
    llamadasHerramienta: number;
  } | null>(null);
  const [probandoWebhook, setProbandoWebhook] = useState(false);

  // Notificaciones y webhooks.
  const [notif, setNotif] = useState({
    webhookUrl: "",
    avisarCuota: true,
    guardarTrazaMcp: true,
  });
  const [guardandoNotif, setGuardandoNotif] = useState(false);

  function aviso(texto: string) {
    setErrMsg("");
    setSavedMsg(texto);
    setTimeout(() => setSavedMsg(""), 4000);
  }

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [ru, re, rg, rn, ro] = await Promise.all([
        fetch("/api/admin/users"),
        fetch("/api/admin/empresa"),
        fetch("/api/admin/gateway"),
        fetch("/api/admin/notificaciones"),
        // El resumen ya calcula todo esto por agente y respeta quién es el
        // dueño de cada uno: aquí solo se suma.
        fetch("/api/admin/overview"),
      ]);
      if (ru.ok) {
        const d = await ru.json();
        setUsuarios(d.usuarios);
        setYo(d.yo);
      }
      if (re.ok) setEmpresa(await re.json());
      if (rg.ok) setGatewayParams(await rg.json());
      if (rn.ok) setNotif(await rn.json());
      if (ro.ok) {
        const { agentes } = (await ro.json()) as {
          agentes: {
            active: boolean;
            conversaciones: number;
            mensajes: number;
            tokens: number;
            costo: number;
            llamadasHerramienta: number;
          }[];
        };
        const suma = (f: (a: (typeof agentes)[number]) => number) =>
          agentes.reduce((t, a) => t + f(a), 0);
        setConsumo({
          agentes: agentes.length,
          activos: agentes.filter((a) => a.active).length,
          conversaciones: suma((a) => a.conversaciones),
          mensajes: suma((a) => a.mensajes),
          tokens: suma((a) => a.tokens),
          costo: suma((a) => a.costo),
          llamadasHerramienta: suma((a) => a.llamadasHerramienta),
        });
      }
    } catch {
      setErrMsg("No se pudo cargar la configuración");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function crearUsuario(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg("");
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nuevo),
    });
    if (!res.ok) {
      setErrMsg(await res.text());
      return;
    }
    // Con el primer usuario creado se cierra la puerta de la contraseña
    // suelta: la sesión actual deja de valer y hay que volver a entrar.
    const eraElPrimero = usuarios.length === 0;
    setNuevo({ username: "", name: "", email: "", password: "", role: "admin" });
    setCreandoUsuario(false);
    await cargar();
    aviso(
      eraElPrimero
        ? "Usuario creado. A partir de ahora hay que entrar con él: vuelve a iniciar sesión."
        : "Usuario creado",
    );
  }

  async function cambiarUsuario(id: string, cambios: Record<string, unknown>) {
    setErrMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...cambios }),
    });
    if (!res.ok) {
      setErrMsg(await res.text());
      return;
    }
    await cargar();
    aviso("Usuario actualizado");
  }

  /**
   * Pone una contraseña nueva y aleatoria a alguien del equipo (para cuando la
   * olvida). Las contraseñas se guardan cifradas: no se pueden ver, solo
   * cambiar. La nueva se muestra una vez para pasársela.
   */
  async function nuevaClave(id: string, nombre: string, usuario: string) {
    if (!confirm(`¿Poner una contraseña nueva a ${nombre}? La actual dejará de funcionar y se cerrarán sus sesiones.`)) return;
    const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const azar = crypto.getRandomValues(new Uint8Array(14));
    const c = Array.from(azar, (n) => abc[n % abc.length]).join("");
    const clave = `${c.slice(0, 5)}-${c.slice(5, 10)}-${c.slice(10)}`;
    setErrMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, password: clave }),
    });
    if (!res.ok) {
      setErrMsg(await res.text());
      return;
    }
    setClaveNueva({ usuario, clave, copiada: false });
  }

  async function borrarUsuario(id: string, nombre: string) {
    if (!confirm(`¿Borrar a ${nombre}? No se puede deshacer.`)) return;
    setErrMsg("");
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setErrMsg(await res.text());
      return;
    }
    await cargar();
    aviso("Usuario borrado");
  }

  async function guardarEmpresa(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg("");
    setGuardandoEmpresa(true);
    try {
      const res = await fetch("/api/admin/empresa", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(empresa),
      });
      if (!res.ok) {
        setErrMsg(await res.text());
        return;
      }
      aviso("Datos de la empresa guardados");
    } finally {
      setGuardandoEmpresa(false);
    }
  }

  async function guardarGateway(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg("");
    setGuardandoGateway(true);
    try {
      const res = await fetch("/api/admin/gateway", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gatewayParams),
      });
      if (!res.ok) {
        setErrMsg(await res.text());
        return;
      }
      aviso("Parámetros del gateway guardados");
    } finally {
      setGuardandoGateway(false);
    }
  }

  async function guardarNotif(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg("");
    setGuardandoNotif(true);
    try {
      const res = await fetch("/api/admin/notificaciones", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notif),
      });
      if (!res.ok) {
        setErrMsg(await res.text());
        return;
      }
      aviso("Notificaciones guardadas");
    } finally {
      setGuardandoNotif(false);
    }
  }

  /**
   * Manda un aviso de prueba y cuenta qué contestó el otro extremo.
   *
   * Prueba la dirección GUARDADA, no la que esté escrita en el campo: si
   * probara el borrador, diría que todo va bien con una URL que no es la que
   * usará el gateway.
   */
  async function probarWebhook() {
    setErrMsg("");
    setProbandoWebhook(true);
    try {
      const res = await fetch("/api/admin/notificaciones/probar", {
        method: "POST",
      });
      if (!res.ok) {
        setErrMsg(await res.text());
        return;
      }
      const r = (await res.json()) as { ok: boolean; detalle: string };
      if (r.ok) {
        aviso(`Webhook contactado: ${r.detalle}`);
      } else {
        setErrMsg(`El webhook no respondió bien: ${r.detalle}`);
      }
    } finally {
      setProbandoWebhook(false);
    }
  }

  return (
    <div className="config-view-container">
      {/* Encabezado del Panel de Configuración */}
      <div className="config-header">
        <div>
          <h2>Configuración del Sistema</h2>
          <p className="config-subtitle">
            Administra los usuarios, datos de la empresa, parámetros globales del gateway e integraciones.
          </p>
        </div>
        {savedMsg && <div className="config-toast-success">✓ {savedMsg}</div>}
        {errMsg && <div className="config-toast-error">⚠ {errMsg}</div>}
      </div>

      {/* Navegación por pestañas. `role="tablist"` para que un lector de
          pantalla lo anuncie como lo que es y no como seis botones sueltos. */}
      <div className="config-tabs" role="tablist" aria-label="Secciones de configuración">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            className={`config-tab-btn ${activeTab === t.id ? "active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            <svg
              className="config-tab-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              {t.icono}
            </svg>
            {t.label}
          </button>
        ))}
      </div>

      {/* Pestaña: Roles y Permisos */}
      {activeTab === "roles" && (
        <>
          <div className="config-roles-grid">
            {ROLES.map((r) => (
              <div key={r.id} className="config-rol-card">
                <div className="config-rol-top">
                  <span
                    className="config-rol-punto"
                    style={{ background: r.color }}
                    aria-hidden
                  />
                  <h3>{r.nombre}</h3>
                  <code className="config-rol-id">{r.id}</code>
                </div>
                <p>{r.descripcion}</p>
                <ul className="config-rol-permisos">
                  {r.permisos.map((p) => (
                    <li key={p}>✓ {p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="config-card">
            <div className="card-header-actions">
              <div>
                <h3>Matriz de permisos</h3>
                <p>
                  Qué zona del panel abre cada rol. En «Usuarios», el
                  administrador puede crear —también propietarios—, pero
                  cambiar roles, desactivar y borrar siguen siendo cosa del
                  propietario.
                </p>
              </div>
            </div>
            <div className="table-wrapper">
              <table className="config-table">
                <thead>
                  <tr>
                    <th>Permiso</th>
                    {ROLES.map((r) => (
                      <th key={r.id}>{r.nombre}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISOS.map((p) => (
                    <tr key={p}>
                      <td>{p}</td>
                      {ROLES.map((r) => (
                        <td key={r.id} className="config-celda-check">
                          {r.permisos.includes(p) ? (
                            <span className="config-si">✓</span>
                          ) : (
                            <span className="config-no">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Pestaña: Consumo.

          Antes aquí había tres tarjetas de precios escritas a mano, con un
          "Business $149" marcado como plan actual y un botón que no hacía
          nada. Ahora son las cifras de la base. */}
      {activeTab === "consumo" && (
        <div className="config-card">
          <div className="card-header-actions">
            <div>
              <h3>Consumo</h3>
              <p>
                Lo que llevan acumulado tus agentes. El costo se calcula con
                los precios del catálogo de modelos, contando por separado los
                tokens de entrada y los de salida.
              </p>
            </div>
          </div>

          {!consumo ? (
            <p className="config-vacio">Cargando…</p>
          ) : (
            <div className="config-consumo-grid">
              <ConsumoDato
                etiqueta="Agentes"
                valor={String(consumo.agentes)}
                pie={`${consumo.activos} activo${consumo.activos === 1 ? "" : "s"}`}
              />
              <ConsumoDato
                etiqueta="Usuarios del panel"
                valor={String(usuarios.length)}
                pie={
                  usuarios.length === 0
                    ? "se entra con ADMIN_PASSWORD"
                    : `${usuarios.filter((u) => u.active).length} activos`
                }
              />
              <ConsumoDato
                etiqueta="Conversaciones"
                valor={consumo.conversaciones.toLocaleString("es")}
                pie={`${consumo.mensajes.toLocaleString("es")} mensajes`}
              />
              <ConsumoDato
                etiqueta="Tokens"
                valor={consumo.tokens.toLocaleString("es")}
                pie="entrada + salida"
              />
              <ConsumoDato
                etiqueta="Costo acumulado"
                valor={`$${consumo.costo.toFixed(2)}`}
                pie="según el catálogo de precios"
              />
              <ConsumoDato
                etiqueta="Llamadas a herramientas"
                valor={consumo.llamadasHerramienta.toLocaleString("es")}
                pie="REST y MCP"
              />
            </div>
          )}

          <p className="hint">
            Solo cuenta los agentes que puedes ver: si no eres propietario, los
            de otras personas no entran en estas cifras. El consumo depende de
            que cada agente tenga activado su contador de tokens.
          </p>
        </div>
      )}

      {/* Pestaña 1: Usuarios */}
      {activeTab === "usuarios" && plan && !plan.funciones.includes("usuarios") && (
        <div className="config-card">
          <FueraDePlan funcion="usuarios" plan={plan.nombre} />
        </div>
      )}

      {activeTab === "usuarios" && (
        <div className="config-card">
          <div className="card-header-actions">
            <div>
              <h3>Gestión de Usuarios y Roles de Acceso</h3>
              <p>Controla quién puede acceder al panel administrativo de Bi-Agents.</p>
            </div>
            <button
              className="btn-primary-sm"
              onClick={() => {
                const abrir = !creandoUsuario;
                // El primero tiene que nacer propietario: al crearlo se cierra
                // la puerta de ADMIN_PASSWORD, y si no manda nadie el panel
                // queda sin quien pueda crear usuarios ni cambiar roles.
                if (abrir && usuarios.length === 0) {
                  setNuevo({ ...nuevo, role: "owner" });
                }
                setCreandoUsuario(abrir);
              }}
            >
              {creandoUsuario ? "Cancelar" : "+ Nuevo Usuario"}
            </button>
          </div>

          {/* Sin usuarios se entra con la contraseña del .env. Conviene
              decirlo antes de crear el primero, porque al hacerlo la sesión
              en curso deja de valer. */}
          {!cargando && usuarios.length === 0 && (
            <div className="config-nota">
              Todavía no hay usuarios: ahora se entra solo con la contraseña de{" "}
              <code>ADMIN_PASSWORD</code>. Al crear el primero esa puerta se
              cierra y habrá que iniciar sesión con el usuario nuevo.
            </div>
          )}

          {creandoUsuario && (
            <form className="config-alta" onSubmit={crearUsuario}>
              <div className="form-grid-2">
                <label className="form-group">
                  <span>Nombre</span>
                  <input
                    value={nuevo.name}
                    onChange={(e) => setNuevo({ ...nuevo, name: e.target.value })}
                    placeholder="Laura Restrepo"
                    required
                  />
                </label>
                <label className="form-group">
                  <span>Usuario</span>
                  <input
                    value={nuevo.username}
                    onChange={(e) =>
                      setNuevo({ ...nuevo, username: e.target.value })
                    }
                    placeholder="lrestrepo"
                    pattern="[a-zA-Z0-9._-]{3,32}"
                    title="Entre 3 y 32 caracteres: letras, números, punto, guión o guión bajo"
                    required
                  />
                </label>
                <label className="form-group">
                  <span>Correo (opcional)</span>
                  <input
                    type="email"
                    value={nuevo.email}
                    onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })}
                  />
                </label>
                <label className="form-group">
                  <span>Contraseña (mínimo 8)</span>
                  <input
                    type="password"
                    value={nuevo.password}
                    onChange={(e) =>
                      setNuevo({ ...nuevo, password: e.target.value })
                    }
                    minLength={8}
                    required
                  />
                </label>
                <label className="form-group">
                  <span>Rol</span>
                  <select
                    value={nuevo.role}
                    onChange={(e) => setNuevo({ ...nuevo, role: e.target.value })}
                  >
                    <option value="owner">Propietario (Owner)</option>
                    <option value="admin">Administrador</option>
                    <option value="viewer">Auditor / Operador</option>
                  </select>
                  {usuarios.length === 0 && (
                    <span className="field-hint">
                      Déjalo en Propietario: si el primer usuario no lo es,
                      nadie podrá crear más ni cambiar roles desde el panel.
                    </span>
                  )}
                </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn-primary-sm">
                  Crear usuario
                </button>
              </div>
            </form>
          )}

          {claveNueva && (
            <div className="config-clave-nueva" role="status">
              <strong>Contraseña nueva lista</strong>
              <span>
                Usuario <code>{claveNueva.usuario}</code> · Contraseña <code>{claveNueva.clave}</code>
              </span>
              <small>Pásasela a esa persona ahora: no se vuelve a mostrar. Podrá cambiarla desde su perfil.</small>
              <div className="config-clave-acciones">
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(`Usuario: ${claveNueva.usuario}
Contraseña: ${claveNueva.clave}`);
                    setClaveNueva({ ...claveNueva, copiada: true });
                  }}
                >
                  {claveNueva.copiada ? "Copiada" : "Copiar"}
                </button>
                <button type="button" className="btn-ghost-sm" onClick={() => setClaveNueva(null)}>
                  Listo
                </button>
              </div>
            </div>
          )}

          <div className="table-wrapper">
            <table className="config-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Username</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>Último Acceso</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cargando && (
                  <tr>
                    <td colSpan={7} className="config-vacio">
                      Cargando…
                    </td>
                  </tr>
                )}
                {!cargando && usuarios.length === 0 && (
                  <tr>
                    <td colSpan={7} className="config-vacio">
                      Aún no hay usuarios creados.
                    </td>
                  </tr>
                )}
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="user-cell">
                        <div className="user-avatar">{u.name.charAt(0)}</div>
                        <span className="user-name">
                          {u.name}
                          {u.id === yo && <em> (tú)</em>}
                        </span>
                      </div>
                    </td>
                    <td><code>@{u.username}</code></td>
                    <td>{u.email ?? "—"}</td>
                    <td>
                      {/* El servidor rechaza cambiarse el rol a uno mismo:
                          si el único propietario se degrada, nadie puede
                          volver a entrar a arreglarlo. */}
                      <select
                        className="config-rol-select"
                        value={u.role}
                        disabled={u.id === yo}
                        onChange={(e) =>
                          cambiarUsuario(u.id, { role: e.target.value })
                        }
                      >
                        {Object.entries(ROL_LABEL).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${u.active ? "status-active" : "status-off"}`}
                      >
                        <span className="status-dot" />{" "}
                        {u.active ? "Activo" : "Desactivado"}
                      </span>
                    </td>
                    <td>{fecha(u.lastLogin)}</td>
                    <td>
                      {/* `aria-label` además del `title`: el title es una
                          ayuda del ratón, no el nombre del botón. */}
                      <div className="table-actions">
                        {u.id !== yo && (
                          <button
                            className="btn-icon"
                            title="Poner contraseña nueva"
                            aria-label={`Poner una contraseña nueva a ${u.name}`}
                            onClick={() => nuevaClave(u.id, u.name, u.username)}
                          >
                            <IconoAccion>
                              <circle cx="7.5" cy="15.5" r="4.5" />
                              <path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2" />
                            </IconoAccion>
                          </button>
                        )}
                        <button
                          className="btn-icon"
                          title={u.active ? "Desactivar" : "Activar"}
                          aria-label={`${u.active ? "Desactivar" : "Activar"} a ${u.name}`}
                          disabled={u.id === yo}
                          onClick={() =>
                            cambiarUsuario(u.id, { active: !u.active })
                          }
                        >
                          <IconoAccion>
                            {u.active ? (
                              <>
                                <circle cx="12" cy="12" r="9" />
                                <path d="m5.6 5.6 12.8 12.8" />
                              </>
                            ) : (
                              <path d="M20 6 9 17l-5-5" />
                            )}
                          </IconoAccion>
                        </button>
                        <button
                          className="btn-icon danger"
                          title="Borrar usuario"
                          aria-label={`Borrar a ${u.name}`}
                          disabled={u.id === yo}
                          onClick={() => borrarUsuario(u.id, u.name)}
                        >
                          <IconoAccion>
                            <path d="M3 6h18" />
                            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                            <path d="M10 11v6M14 11v6" />
                          </IconoAccion>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pestaña 2: Datos de la Empresa */}
      {activeTab === "empresa" && (
        <form className="config-card" onSubmit={guardarEmpresa}>
          <h3>Información Organizacional</h3>
          <p>Estos datos se utilizan para la personalización institucional y reportes.</p>

          {/* Solo los campos que la API sabe guardar. Zona horaria y moneda
              estaban en el formulario pero no existen en la base: se veían
              como guardados y al recargar volvían al valor de antes. */}
          <div className="form-grid-2">
            <label className="form-group">
              <span>Nombre de la Empresa / Organización</span>
              <input
                type="text"
                value={empresa.nombre}
                onChange={(e) => setEmpresa({ ...empresa, nombre: e.target.value })}
                placeholder="Bi-Agents Enterprise"
              />
            </label>

            <label className="form-group">
              <span>Identificación Fiscal (NIT / RFC)</span>
              <input
                type="text"
                value={empresa.nit}
                onChange={(e) => setEmpresa({ ...empresa, nit: e.target.value })}
              />
            </label>

            <label className="form-group">
              <span>Correo de Contacto Institucional</span>
              <input
                type="email"
                value={empresa.email}
                onChange={(e) => setEmpresa({ ...empresa, email: e.target.value })}
              />
            </label>

            <label className="form-group">
              <span>Teléfono</span>
              <input
                type="tel"
                value={empresa.telefono}
                onChange={(e) => setEmpresa({ ...empresa, telefono: e.target.value })}
              />
            </label>

            <label className="form-group">
              <span>Sitio Web Oficial</span>
              <input
                type="url"
                value={empresa.web}
                onChange={(e) => setEmpresa({ ...empresa, web: e.target.value })}
                placeholder="https://bi-voo.com"
              />
            </label>

            <label className="form-group">
              <span>Dirección</span>
              <input
                type="text"
                value={empresa.direccion}
                onChange={(e) => setEmpresa({ ...empresa, direccion: e.target.value })}
              />
            </label>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary-sm"
              disabled={guardandoEmpresa}
            >
              {guardandoEmpresa ? "Guardando…" : "Guardar Cambios de Empresa"}
            </button>
          </div>
        </form>
      )}

      {/* Pestaña 3: Parámetros del Gateway */}
      {activeTab === "gateway" && (
        <form className="config-card" onSubmit={guardarGateway}>
          <h3>Parámetros Globales del IA Gateway</h3>
          <p>Configura las políticas predeterminadas para los agentes conectados.</p>

          <div className="form-grid-2">
            <label className="form-group">
              <span>Proveedor IA Predeterminado</span>
              <select
                value={gatewayParams.defaultProvider}
                onChange={(e) =>
                  setGatewayParams({ ...gatewayParams, defaultProvider: e.target.value })
                }
              >
                <option value="anthropic">Anthropic (Claude)</option>
                <option value="openai">OpenAI (ChatGPT)</option>
              </select>
            </label>

            <label className="form-group">
              <span>Modelo Global por Defecto</span>
              <input
                type="text"
                value={gatewayParams.defaultModel}
                onChange={(e) =>
                  setGatewayParams({ ...gatewayParams, defaultModel: e.target.value })
                }
              />
            </label>

            <label className="form-group">
              <span>Mensajes por minuto de un agente nuevo</span>
              <input
                type="number"
                min={0}
                max={10000}
                value={gatewayParams.defaultRateLimit}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    defaultRateLimit: parseInt(e.target.value) || 0,
                  })
                }
              />
              <span className="field-hint">
                0 = sin límite. Cada agente puede cambiarlo luego en su ficha.
              </span>
            </label>

            <label className="form-group">
              <span>Duración de Sesión Admin (Horas)</span>
              <input
                type="number"
                min={1}
                max={720}
                value={gatewayParams.sessionHours}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    sessionHours: parseInt(e.target.value) || 8,
                  })
                }
              />
              <span className="field-hint">
                Se aplica en el siguiente inicio de sesión.
              </span>
            </label>

            <label className="form-group">
              <span>Retención de Logs de Auditoría (Días)</span>
              <input
                type="number"
                min={1}
                max={3650}
                value={gatewayParams.auditRetentionDays}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    auditRetentionDays: parseInt(e.target.value) || 90,
                  })
                }
              />
              <span className="field-hint">
                Los registros más viejos se borran solos, como mucho una vez
                al día. También a mano: <code>npm run auditoria:limpiar</code>.
              </span>
            </label>

            <label className="form-group">
              <span>Avisar si un agente gasta más de (USD / mes)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={gatewayParams.avisoCostoMensual}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    avisoCostoMensual: parseFloat(e.target.value) || 0,
                  })
                }
              />
              <span className="field-hint">
                0 = sin aviso. El aviso sale en la barra del panel. Se puede
                apagar del todo en Notificaciones.
              </span>
            </label>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary-sm"
              disabled={guardandoGateway}
            >
              {guardandoGateway ? "Guardando…" : "Guardar Parámetros del Gateway"}
            </button>
          </div>
        </form>
      )}

      {/* Pestaña 4: Notificaciones */}
      {activeTab === "notificaciones" && (
        <form className="config-card" onSubmit={guardarNotif}>
          <h3>Integraciones & Webhooks de Notificación</h3>
          <p>Configura los canales de alerta y callbacks en tiempo real.</p>

          <div className="form-grid-1">
            <label className="form-group">
              <span>URL de Webhook para Eventos del Sistema</span>
              <input
                type="url"
                placeholder="https://tu-dominio.com/api/webhooks/bi-voo"
                value={notif.webhookUrl}
                onChange={(e) =>
                  setNotif({ ...notif, webhookUrl: e.target.value })
                }
              />
              <span className="field-hint">
                Recibe un POST con JSON cuando se crea o se borra un agente.
                Guarda primero la dirección y luego pruébala.
              </span>
            </label>

            <div className="form-actions" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="btn-ghost-sm"
                disabled={probandoWebhook || !notif.webhookUrl}
                onClick={probarWebhook}
              >
                {probandoWebhook ? "Enviando…" : "Probar webhook"}
              </button>
            </div>

            <div className="checkbox-group">
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={notif.avisarCuota}
                  onChange={(e) =>
                    setNotif({ ...notif, avisarCuota: e.target.checked })
                  }
                />
                {/* Antes decía "por email … el 90% de su cuota". No había
                    forma de enviar correo ni cuota que superar. */}
                <span>
                  Avisar en el panel cuando un agente pase del gasto mensual
                  fijado en Parámetros del gateway
                </span>
              </label>
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={notif.guardarTrazaMcp}
                  onChange={(e) =>
                    setNotif({ ...notif, guardarTrazaMcp: e.target.checked })
                  }
                />
                <span>Guardar traza completa de herramientas MCP invocadas</span>
              </label>
            </div>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary-sm"
              disabled={guardandoNotif}
            >
              {guardandoNotif ? "Guardando…" : "Guardar Webhooks y Alertas"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
