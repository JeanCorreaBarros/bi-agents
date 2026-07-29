"use client";

import React, { useCallback, useEffect, useState } from "react";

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
  | "planes"
  | "gateway"
  | "notificaciones";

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

const PLANES = [
  {
    id: "starter",
    nombre: "Starter",
    precio: "$0",
    periodo: "/ mes",
    resumen: "Para probar la plataforma.",
    limites: ["3 agentes", "1.000 mensajes / mes", "1 usuario", "Soporte por correo"],
  },
  {
    id: "business",
    nombre: "Business",
    precio: "$149",
    periodo: "/ mes",
    resumen: "Para equipos que ya operan con agentes.",
    limites: ["25 agentes", "100.000 mensajes / mes", "10 usuarios", "Soporte prioritario"],
    actual: true,
  },
  {
    id: "enterprise",
    nombre: "Enterprise",
    precio: "A medida",
    periodo: "",
    resumen: "Volumen alto y requisitos propios.",
    limites: ["Agentes ilimitados", "Mensajes a convenir", "Usuarios ilimitados", "SLA y soporte dedicado"],
  },
];

export function ConfiguracionView() {
  const [activeTab, setActiveTab] = useState<TabType>("usuarios");
  const [savedMsg, setSavedMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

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
  });
  const [guardandoGateway, setGuardandoGateway] = useState(false);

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
      const [ru, re, rg, rn] = await Promise.all([
        fetch("/api/admin/users"),
        fetch("/api/admin/empresa"),
        fetch("/api/admin/gateway"),
        fetch("/api/admin/notificaciones"),
      ]);
      if (ru.ok) {
        const d = await ru.json();
        setUsuarios(d.usuarios);
        setYo(d.yo);
      }
      if (re.ok) setEmpresa(await re.json());
      if (rg.ok) setGatewayParams(await rg.json());
      if (rn.ok) setNotif(await rn.json());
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

      {/* Navegación por Pestañas */}
      <div className="config-tabs">
        <button
          className={`config-tab-btn ${activeTab === "usuarios" ? "active" : ""}`}
          onClick={() => setActiveTab("usuarios")}
        >
          👥 Usuarios
        </button>
        <button
          className={`config-tab-btn ${activeTab === "roles" ? "active" : ""}`}
          onClick={() => setActiveTab("roles")}
        >
          🛡️ Roles y Permisos
        </button>
        <button
          className={`config-tab-btn ${activeTab === "empresa" ? "active" : ""}`}
          onClick={() => setActiveTab("empresa")}
        >
          🏢 Empresa
        </button>
        <button
          className={`config-tab-btn ${activeTab === "planes" ? "active" : ""}`}
          onClick={() => setActiveTab("planes")}
        >
          💳 Planes
        </button>
        <button
          className={`config-tab-btn ${activeTab === "gateway" ? "active" : ""}`}
          onClick={() => setActiveTab("gateway")}
        >
          ⚡ Parámetros del Gateway
        </button>
        <button
          className={`config-tab-btn ${activeTab === "notificaciones" ? "active" : ""}`}
          onClick={() => setActiveTab("notificaciones")}
        >
          🔔 Notificaciones & Webhooks
        </button>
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

      {/* Pestaña: Planes */}
      {activeTab === "planes" && (
        <div className="config-planes-grid">
          {PLANES.map((p) => (
            <div
              key={p.id}
              className={`config-plan-card ${p.actual ? "actual" : ""}`}
            >
              {p.actual && <span className="config-plan-badge">Plan actual</span>}
              <h3>{p.nombre}</h3>
              <div className="config-plan-precio">
                {p.precio}
                <span>{p.periodo}</span>
              </div>
              <p>{p.resumen}</p>
              <ul className="config-plan-limites">
                {p.limites.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <button
                className={p.actual ? "btn-ghost-sm" : "btn-primary-sm"}
                disabled={p.actual}
              >
                {p.actual ? "En uso" : "Cambiar a este plan"}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Pestaña 1: Usuarios */}
      {activeTab === "usuarios" && (
        <div className="config-card">
          <div className="card-header-actions">
            <div>
              <h3>Gestión de Usuarios y Roles de Acceso</h3>
              <p>Controla quién puede acceder al panel administrativo de Bi-voo Agents.</p>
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
                      <div className="table-actions">
                        <button
                          className="btn-icon"
                          title={u.active ? "Desactivar" : "Activar"}
                          disabled={u.id === yo}
                          onClick={() =>
                            cambiarUsuario(u.id, { active: !u.active })
                          }
                        >
                          {u.active ? "🚫" : "✅"}
                        </button>
                        <button
                          className="btn-icon danger"
                          title="Borrar usuario"
                          disabled={u.id === yo}
                          onClick={() => borrarUsuario(u.id, u.name)}
                        >
                          🗑️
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
                placeholder="Bi-voo Agents Enterprise"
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
                Se guarda el valor, pero todavía no hay tarea que borre
                registros antiguos.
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
                La dirección se guarda, pero todavía no hay nada que dispare
                los envíos.
              </span>
            </label>

            <div className="checkbox-group">
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={notif.avisarCuota}
                  onChange={(e) =>
                    setNotif({ ...notif, avisarCuota: e.target.checked })
                  }
                />
                <span>
                  Notificar por email cuando un agente supere el 90% de su cuota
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
