"use client";

import React, { useState } from "react";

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
    descripcion: "Control total. Único que puede crear usuarios y borrar agentes.",
    color: "#a855f7",
    permisos: ["Agentes", "Usuarios", "Facturación", "Claves y secretos", "Auditoría"],
  },
  {
    id: "admin",
    nombre: "Administrador",
    descripcion: "Gestiona agentes y su configuración, pero no toca usuarios ni el plan.",
    color: "#3b82f6",
    permisos: ["Agentes", "Claves y secretos", "Auditoría"],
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

  // Datos del formulario de la empresa
  const [empresa, setEmpresa] = useState({
    nombre: "Bi-voo Agents Enterprise",
    nit: "BIV-901.482.930-1",
    email: "admin@bi-voo.com",
    sitioWeb: "https://bi-voo.com",
    zonaHoraria: "America/Bogota (UTC-5)",
    moneda: "USD ($)",
  });

  // Lista demo/real de usuarios del sistema
  const [usuarios] = useState([
    {
      id: "u1",
      name: "Jean Correa",
      username: "admin",
      email: "jean@bi-voo.com",
      role: "owner",
      roleLabel: "Propietario (Owner)",
      status: "Activo",
      lastLogin: "Hace 5 minutos",
    },
    {
      id: "u2",
      name: "Carlos Mendoza",
      username: "cmendoza",
      email: "carlos@bi-voo.com",
      role: "admin",
      roleLabel: "Administrador",
      status: "Activo",
      lastLogin: "Ayer, 18:42",
    },
    {
      id: "u3",
      name: "Laura Restrepo",
      username: "lrestrepo",
      email: "laura@bi-voo.com",
      role: "viewer",
      roleLabel: "Auditor / Operador",
      status: "Activo",
      lastLogin: "Hace 3 días",
    },
  ]);

  // Parámetros del Gateway
  const [gatewayParams, setGatewayParams] = useState({
    defaultProvider: "anthropic",
    defaultModel: "claude-3-5-sonnet-20241022",
    rateLimit: 60,
    sessionHours: 8,
    auditRetentionDays: 90,
  });

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg("¡Configuración guardada exitosamente!");
    setTimeout(() => setSavedMsg(""), 4000);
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
                <p>Qué zona del panel abre cada rol.</p>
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

      {/* Pestaña 1: Usuarios y Roles */}
      {activeTab === "usuarios" && (
        <div className="config-card">
          <div className="card-header-actions">
            <div>
              <h3>Gestión de Usuarios y Roles de Acceso</h3>
              <p>Controla quién puede acceder al panel administrativo de Bi-voo Agents.</p>
            </div>
            <button className="btn-primary-sm">
              + Nuevo Usuario
            </button>
          </div>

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
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="user-cell">
                        <div className="user-avatar">{u.name.charAt(0)}</div>
                        <span className="user-name">{u.name}</span>
                      </div>
                    </td>
                    <td><code>@{u.username}</code></td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`role-badge role-${u.role}`}>
                        {u.roleLabel}
                      </span>
                    </td>
                    <td>
                      <span className="status-pill status-active">
                        <span className="status-dot" /> {u.status}
                      </span>
                    </td>
                    <td>{u.lastLogin}</td>
                    <td>
                      <div className="table-actions">
                        <button className="btn-icon" title="Editar permisos">✏️</button>
                        <button className="btn-icon danger" title="Desactivar usuario">🚫</button>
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
        <form className="config-card" onSubmit={handleSave}>
          <h3>Información Organizacional</h3>
          <p>Estos datos se utilizan para la personalización institucional y reportes.</p>

          <div className="form-grid-2">
            <label className="form-group">
              <span>Nombre de la Empresa / Organización</span>
              <input
                type="text"
                value={empresa.nombre}
                onChange={(e) => setEmpresa({ ...empresa, nombre: e.target.value })}
                required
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
                required
              />
            </label>

            <label className="form-group">
              <span>Sitio Web Oficial</span>
              <input
                type="url"
                value={empresa.sitioWeb}
                onChange={(e) => setEmpresa({ ...empresa, sitioWeb: e.target.value })}
              />
            </label>

            <label className="form-group">
              <span>Zona Horaria Principal</span>
              <select
                value={empresa.zonaHoraria}
                onChange={(e) => setEmpresa({ ...empresa, zonaHoraria: e.target.value })}
              >
                <option value="America/Bogota (UTC-5)">America/Bogota (UTC-5)</option>
                <option value="America/Mexico_City (UTC-6)">America/Mexico_City (UTC-6)</option>
                <option value="America/Argentina/Buenos_Aires (UTC-3)">America/Buenos_Aires (UTC-3)</option>
                <option value="Europe/Madrid (UTC+1)">Europe/Madrid (UTC+1)</option>
              </select>
            </label>

            <label className="form-group">
              <span>Moneda de Operación</span>
              <select
                value={empresa.moneda}
                onChange={(e) => setEmpresa({ ...empresa, moneda: e.target.value })}
              >
                <option value="USD ($)">USD ($)</option>
                <option value="COP ($)">COP ($)</option>
                <option value="MXN ($)">MXN ($)</option>
                <option value="EUR (€)">EUR (€)</option>
              </select>
            </label>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary">
              Guardar Cambios de Empresa
            </button>
          </div>
        </form>
      )}

      {/* Pestaña 3: Parámetros del Gateway */}
      {activeTab === "gateway" && (
        <form className="config-card" onSubmit={handleSave}>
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
              <span>Límite de Peticiones (Rate Limit / min por IP)</span>
              <input
                type="number"
                value={gatewayParams.rateLimit}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    rateLimit: parseInt(e.target.value) || 30,
                  })
                }
              />
            </label>

            <label className="form-group">
              <span>Duración de Sesión Admin (Horas)</span>
              <input
                type="number"
                value={gatewayParams.sessionHours}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    sessionHours: parseInt(e.target.value) || 8,
                  })
                }
              />
            </label>

            <label className="form-group">
              <span>Retención de Logs de Auditoría (Días)</span>
              <input
                type="number"
                value={gatewayParams.auditRetentionDays}
                onChange={(e) =>
                  setGatewayParams({
                    ...gatewayParams,
                    auditRetentionDays: parseInt(e.target.value) || 90,
                  })
                }
              />
            </label>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary">
              Guardar Parámetros del Gateway
            </button>
          </div>
        </form>
      )}

      {/* Pestaña 4: Notificaciones */}
      {activeTab === "notificaciones" && (
        <form className="config-card" onSubmit={handleSave}>
          <h3>Integraciones & Webhooks de Notificación</h3>
          <p>Configura los canales de alerta y callbacks en tiempo real.</p>

          <div className="form-grid-1">
            <label className="form-group">
              <span>URL de Webhook para Eventos del Sistema</span>
              <input
                type="url"
                placeholder="https://tu-dominio.com/api/webhooks/bi-voo"
                defaultValue="https://api.bi-voo.com/webhooks/gateway-events"
              />
              <span className="field-hint">Recibirá payloads cuando ocurra un fallo de API o alerta de seguridad.</span>
            </label>

            <div className="checkbox-group">
              <label className="checkbox-item">
                <input type="checkbox" defaultChecked />
                <span>Notificar por email cuando un agente supere el 90% de su cuota</span>
              </label>
              <label className="checkbox-item">
                <input type="checkbox" defaultChecked />
                <span>Guardar traza completa de herramientas MCP invocadas</span>
              </label>
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary">
              Guardar Webhooks y Alertas
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
