"use client";

import { useCallback, useEffect, useState } from "react";
import { AgentOrb } from "../../../widget/AgentChat";
import { AppDashboard } from "./AppDashboard";
import { ConfiguracionView } from "./ConfiguracionView";
import { SECCIONES, SECCION_POR_DEFECTO } from "./secciones";
import { Overview } from "./Overview";
import { AvisosHost } from "./Avisos";
import { ProfileMenu } from "./ProfileMenu";
import { AdminLoader } from "./Loader";
import { type AppRow, type Provider, MODEL_HINTS } from "./types";
import "./admin.css";

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [verPass, setVerPass] = useState(false);
  const [loginErr, setLoginErr] = useState("");
  /** Mientras el servidor comprueba las credenciales. */
  const [entrando, setEntrando] = useState(false);
  /** Vista de configuración abierta desde el pie del menú. */
  const [configurando, setConfigurando] = useState(false);
  /** Bloque abierto de la ficha del agente. Lo manda el menú lateral. */
  const [seccion, setSeccion] = useState(SECCION_POR_DEFECTO);
  const [apps, setApps] = useState<AppRow[]>([]);
  /**
   * Rol de quien está dentro. Solo el propietario ve agentes de otros, así
   * que es lo que decide si se enseña de quién es cada uno.
   */
  const [rol, setRol] = useState<string>("");
  /** Nombre de la empresa (Configuración → Empresa). Vacío = no configurado. */
  const [empresa, setEmpresa] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [avisos, setAvisos] = useState<
    { nivel: "alto" | "medio"; texto: string }[]
  >([]);
  /** Avisos que el admin decidió ocultar (se recuerdan en este navegador). */
  const [ocultos, setOcultos] = useState<string[]>([]);
  /**
   * Sidebar en pantallas estrechas. En escritorio siempre está a la vista;
   * aquí solo controla el panel deslizante del móvil.
   */
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    try {
      setOcultos(JSON.parse(localStorage.getItem("avisosOcultos") ?? "[]"));
    } catch {
      /* almacenamiento no disponible: se muestran todos */
    }
  }, []);

  function ocultarAviso(texto: string) {
    const nuevo = [...ocultos, texto];
    setOcultos(nuevo);
    try {
      localStorage.setItem("avisosOcultos", JSON.stringify(nuevo));
    } catch {
      /* sin persistencia, pero se oculta en esta sesión */
    }
  }

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/apps");
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    const d = await res.json();
    setApps(d.apps);
    setAuthed(true);
    // No se preselecciona ningún agente: al entrar manda la vista de
    // conjunto. Antes se caía sobre el primero y con varios agentes no había
    // forma de ver el estado general.

    fetch("/api/admin/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => h && setAvisos(h.avisos))
      .catch(() => { });

    fetch("/api/admin/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => p && setRol(p.role ?? ""))
      .catch(() => { });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // La marca se pide aparte de `load`: la pantalla de acceso también la
  // enseña, y ahí todavía no hay sesión con la que cargar nada más.
  useEffect(() => {
    fetch("/api/marca")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setEmpresa(d.empresa ?? ""))
      .catch(() => {
        /* sin nombre de empresa el panel se ve igual, solo sin marca */
      });
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setLoginErr("");
    setEntrando(true);
    try {
      // El usuario viaja siempre: mientras no haya ninguno creado el servidor
      // lo ignora, pero en cuanto exista el primero es obligatorio.
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: usuario, password }),
      });
      if (!res.ok) {
        // El motivo lo decide el servidor: decir siempre "contraseña
        // incorrecta" confundía cuando el que fallaba era el usuario.
        setLoginErr((await res.text()) || "Usuario o contraseña incorrectos");
        return;
      }
      setPassword("");
      await load();
    } catch {
      setLoginErr("No se pudo conectar con el servidor");
    } finally {
      setEntrando(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
    setApps([]);
    setSelected(null);
  }

  if (authed === null) {
    return <AdminLoader />;
  }

  if (!authed) {
    return (
      <div className="login-split">
        {/* Un único fondo espacial para las dos mitades: si cada lado pinta el
            suyo se nota la costura en el centro. */}
        <div className="login-bg-grid" aria-hidden />
        <div className="login-bg-stars" aria-hidden />
        <div className="login-arte-glow" aria-hidden />

        {/* Lado izquierdo: la marca y el gráfico de orbes. */}
        <div className="login-arte">
          {/* Contenido izquierdo */}
          <div className="login-arte-content">
            <div className="login-arte-header">
              <div className="login-logo-orb">
                <AgentOrb size={28} accent="#8b5cf6" mood="idle" />
              </div>
              <span className="login-logo-text">Bi-voo <span>Agents</span></span>
            </div>

            <div className="login-arte-txt">
              <h2>
                La plataforma donde tus <span>agentes IA</span> colaboran entre sí.
              </h2>
              <p>
                Automatiza procesos, conecta tus aplicaciones y permite que cada agente trabaje con
                herramientas y permisos independientes.
              </p>

              <div className="login-arte-features">
                <div className="feature-badge">
                  <div className="feature-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                  </div>
                  <span>Multiagente</span>
                </div>
                <div className="feature-badge">
                  <div className="feature-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
                  </div>
                  <span>Seguro</span>
                </div>
                <div className="feature-badge">
                  <div className="feature-icon" style={{ color: '#f59e0b' }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
                  </div>
                  <span>Sin código</span>
                </div>
                <div className="feature-badge">
                  <div className="feature-icon" style={{ color: '#3b82f6' }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
                  </div>
                  {/* El salto se oculta en móvil, donde la insignia es una
                      píldora de una sola línea; de ahí el espacio antes. */}
                  <span>+50 <br />Integraciones</span>
                </div>
              </div>
            </div>
          </div>

          {/* Imagen de orbes flotantes en el centro */}
          <div className="orb-graph-container">
            <img src="/descargas/img1.png" alt="Gráfico de agentes conectados" className="orb-graph-img" />
          </div>
        </div>

        {/* Lado derecho: el formulario. */}
        <div className="login-form-lado">
          <div className="login-glass-panel">
            <div className="login-glass-header">
              <div className="login-glass-logo">
                <AgentOrb size={35} accent="#8b5cf6" mood="idle" />
                <span>
                  Bi-voo <strong>Agents</strong>
                  {empresa && <em className="login-empresa">{empresa}</em>}
                </span>
              </div>
              <div className="login-theme-toggle">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>
                <div className="toggle-switch"></div>
              </div>
            </div>

            <div className="login-caja">
              <h1>Bienvenido de nuevo</h1>
              {/* El espacio antes del salto es necesario: en móvil el <br> se
                  oculta y sin él quedaba "acceder alpanel". */}
              <p className="login-sub">
                Ingresa tus credenciales para acceder al <br />panel de control.
              </p>

              <form onSubmit={login}>
                <label className="login-campo">
                  <div className="login-campo-label">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    Usuario
                  </div>
                  <span className="login-input-wrap">
                    <input
                      type="text"
                      placeholder="Ingresa tu usuario"
                      value={usuario}
                      onChange={(e) => setUsuario(e.target.value)}
                      autoComplete="username"
                      autoFocus
                    />
                  </span>
                </label>

                <label className="login-campo">
                  <div className="login-campo-label">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    Contraseña
                  </div>
                  <span className="login-input-wrap">
                    <input
                      type={verPass ? "text" : "password"}
                      placeholder="Ingresa tu contraseña"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="login-ojo"
                      onClick={() => setVerPass((v) => !v)}
                      aria-label={
                        verPass ? "Ocultar contraseña" : "Mostrar contraseña"
                      }
                      title={verPass ? "Ocultar" : "Mostrar"}
                    >
                      {verPass ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22" /></svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                      )}
                    </button>
                  </span>
                </label>

                <div className="login-options">
                  <label className="login-checkbox">
                    <input type="checkbox" defaultChecked />
                    <span className="checkmark"></span>
                    Recuérdame
                  </label>
                  <a href="#" className="login-forgot">¿Olvidaste tu contraseña?</a>
                </div>

                {loginErr && <p className="err login-err">{loginErr}</p>}

                {/* Validar puede tardar: sin señal en el botón se vuelve a
                    pulsar creyendo que no se registró el clic. */}
                <button
                  type="submit"
                  className="login-entrar"
                  disabled={entrando}
                  aria-busy={entrando}
                >
                  {entrando ? (
                    <>
                      <span className="login-spinner" aria-hidden />
                      Validando…
                    </>
                  ) : (
                    <>
                      Iniciar Sesión
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                    </>
                  )}
                </button>
              </form>

              {/* 
              <div className="login-divider">
                <span>o continúa con</span>
              </div>

              <div className="login-social-buttons">
                <button type="button" className="social-btn">
                  <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
                  Continuar con Google
                </button>
                <button type="button" className="social-btn">
                  <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#F25022" d="M1 1h10.5v10.5H1z" /><path fill="#00A4EF" d="M12.5 1H23v10.5H12.5z" /><path fill="#7FBA00" d="M1 12.5h10.5V23H1z" /><path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" /></svg>
                  Continuar con Microsoft
                </button>
                <button type="button" className="social-btn">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M17.05 11.46c-.04-2.35 1.92-3.49 2.01-3.54-1.11-1.64-2.85-1.86-3.47-1.89-1.49-.15-2.91.89-3.66.89-.76 0-1.93-.86-3.16-.84-1.61.02-3.11.94-3.95 2.4-1.7 2.95-.44 7.31 1.22 9.71.81 1.17 1.76 2.48 3.04 2.43 1.23-.05 1.7-.8 3.19-.8 1.48 0 1.98.8 3.23.77 1.3-.02 2.13-1.19 2.94-2.37 1.01-1.49 1.43-2.93 1.45-3.01-.03-.01-2.73-1.04-2.79-3.75z" /><path d="M15.11 4.79c.67-.81 1.13-1.94.99-3.07-1 .04-2.18.66-2.87 1.48-.61.73-1.15 1.88-.99 2.99 1.1.09 2.2-.53 2.87-1.4z" /></svg>
                  Continuar con Apple
                </button>
              </div>
              */ }
            </div>

            <div className="login-glass-footer">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>
              Acceso seguro · Bi-voo Agents Enterprise
            </div>
          </div>
        </div>

        {/* Cuelga del contenedor general y no de la columna izquierda: apilado
            en móvil tiene que quedarse abajo del todo, no en mitad del texto. */}
        <div className="login-arte-footer">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>
          © 2025 Bi-voo Agents Enterprise. Todos los derechos reservados.
        </div>
      </div>
    );
  }

  const app = apps.find((a) => a.id === selected) ?? null;
  /** En la portada, el menú lateral no repite lo que ya se ve en tarjetas. */
  const enResumen = !app && !creando && !configurando;

  return (
    <div className="shell">
      {/* Capa oscura del móvil: tocar fuera cierra el menú. */}
      {menu && (
        <div
          className="sidebar-fondo"
          onClick={() => setMenu(false)}
          aria-hidden
        />
      )}

      {/* ---------- Sidebar ---------- */}
      <aside className={`sidebar ${menu ? "abierto" : ""}`}>
        <div className="brand">
          <AgentOrb size={34} accent="#a855f7" mood="idle" />
          <div>
            <div className="brand-name">Bi-voo Agents</div>
            {/* Nombre de la empresa de Configuración → Empresa. Hasta ahora
                esos datos se guardaban y no aparecían en ningún sitio. */}
            {empresa && <div className="brand-sub">{empresa}</div>}
          </div>
        </div>

        {/* Volver a la vista de conjunto: con varios agentes, es el sitio
            desde el que se decide a cuál entrar. */}
        <button
          className={`side-item side-inicio ${enResumen ? "active" : ""}`}
          onClick={() => {
            setSelected(null);
            setCreando(false);
            setConfigurando(false);
            setMenu(false);
          }}
        >
          <span className="side-inicio-icono" aria-hidden>
            ◧
          </span>
          <span className="side-item-text">
            <span className="side-item-name">Dashboard</span>
            <span className="side-item-sub">todos los agentes</span>
          </span>
        </button>

        {/* Dentro de un agente el menú deja de listar agentes y pasa a ser el
            índice de su ficha: con 17 tarjetas a la vez no había forma de
            encontrar nada. Para cambiar de agente se sale por «Dashboard». */}
        {app ? (
          <>
            <div className="side-label">{app.name}</div>
            <nav className="side-nav">
              {SECCIONES.map((s) => (
                <button
                  key={s.id}
                  className={`side-seccion ${seccion === s.id ? "active" : ""}`}
                  onClick={() => {
                    setSeccion(s.id);
                    setMenu(false);
                  }}
                >
                  <span className="side-seccion-name">{s.titulo}</span>
                  <span className="side-seccion-sub">{s.descripcion}</span>
                </button>
              ))}
            </nav>
          </>
        ) : (
          /* En el resumen los agentes ya se ven en tarjetas y el botón de
             crear está en su cabecera: repetirlos aquí solo duplicaba. */
          !enResumen && (
            <nav className="side-nav">
              {apps.map((a) => {
                const hasKey = a.keys.includes(a.provider);
                return (
                  <button
                    key={a.id}
                    className="side-item"
                    onClick={() => {
                      setSelected(a.id);
                      setSeccion(SECCION_POR_DEFECTO);
                      setCreando(false);
                      setConfigurando(false);
                      setMenu(false);
                    }}
                  >
                    <span className="side-orb">
                      <AgentOrb size={30} accent={a.accentColor} mood="idle" />
                    </span>
                    <span className="side-item-text">
                      <span className="side-item-name">{a.name}</span>
                      <span className="side-item-sub">
                        {a.provider}
                        {a.active ? "" : " · desactivado"}
                        {hasKey ? "" : " · sin clave"}
                        {/* De quién es, solo para el propietario: es el único
                            que ve agentes que no creó él. */}
                        {rol === "owner" &&
                          (a.ownerName
                            ? ` · de ${a.ownerName}`
                            : " · sin dueño")}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>
          )
        )}

        {/* Pie del menú: lo que no es un agente se agrupa abajo, separado de la
            lista, para que el cuerpo del menú hable solo de agentes. */}
        <div className="side-footer">
          <button
            className={`side-footer-item ${configurando ? "active" : ""}`}
            onClick={() => {
              setConfigurando(true);
              setSelected(null);
              setCreando(false);
              setMenu(false);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Configuración
          </button>

          <a className="side-footer-item" href="/admin/docs/README">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            Documentación
          </a>
        </div>
      </aside>

      {/* ---------- Contenido ---------- */}
      <div className="content">
        <header className="topbar">
          {/* Solo visible en pantallas estrechas (lo oculta el CSS) */}
          <button
            className="menu-btn"
            onClick={() => setMenu(true)}
            aria-label="Abrir menú de agentes"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7h16M4 12h16M4 17h16"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <div className="topbar-txt">
            <h1 className="topbar-title">
              {configurando
                ? "Configuración"
                : creando
                  ? "Nuevo agente"
                  : (app?.name ?? "Dashboard")}
            </h1>
            <div className="topbar-sub">
              {configurando
                ? "Usuarios, roles, empresa y planes"
                : creando
                  ? "Configúralo en un minuto"
                  : app
                    ? `${app.provider} · ${app.model}`
                    : `${apps.length} ${apps.length === 1 ? "agente" : "agentes"} configurados`}
            </div>
          </div>
          <ProfileMenu onLogout={logout} />
        </header>

        <div className="content-body">
          {avisos
            .filter((a) => !ocultos.includes(a.texto))
            .map((a, i) => (
              <div key={i} className={`aviso aviso-${a.nivel}`}>
                <span>
                  {a.nivel === "alto" ? "🔴" : "🟡"} {a.texto}
                </span>
                <button
                  className="aviso-x"
                  aria-label="Ocultar aviso"
                  onClick={() => ocultarAviso(a.texto)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M18 6 6 18M6 6l12 12"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            ))}

          {configurando ? (
            <ConfiguracionView />
          ) : creando ? (
            <NewApp
              onCancel={() => setCreando(false)}
              onCreated={async (id) => {
                setCreando(false);
                await load();
                setSelected(id);
              }}
            />
          ) : app ? (
            <AppDashboard app={app} onChange={load} seccion={seccion} rol={rol} />
          ) : (
            /* Sin agente elegido se ve el conjunto, no un hueco. También es
               lo primero que aparece al entrar. */
            <Overview
              onAbrir={(id) => {
                setSelected(id);
                setSeccion(SECCION_POR_DEFECTO);
              }}
              onCrear={() => setCreando(true)}
            />
          )}
        </div>
      </div>

      {/* Diálogos de confirmación y avisos, en vez de los del navegador. */}
      <AvisosHost />
    </div>
  );
}

/* ---------- Crear agente ---------- */

function NewApp({
  onCreated,
  onCancel,
}: {
  onCreated: (id: string) => void;
  onCancel: () => void;
}) {
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [provider, setProvider] = useState<Provider>("anthropic");
  const [model, setModel] = useState(MODEL_HINTS.anthropic);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  /** true mientras no se sepa qué proveedor y modelo propone el gateway. */
  const [cargandoDefectos, setCargandoDefectos] = useState(true);

  // El formulario se precarga con lo que haya en Configuración → Parámetros
  // del gateway. Si el administrador puso ahí OpenAI, el agente nuevo debe
  // proponer OpenAI, no lo que diga el código.
  useEffect(() => {
    fetch("/api/admin/gateway")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setProvider(d.defaultProvider as Provider);
        setModel(d.defaultModel);
      })
      .catch(() => {
        /* sin parámetros se queda con la propuesta del código */
      })
      .finally(() => setCargandoDefectos(false));
  }, []);

  return (
    <form
      className="panel panel-wide"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr("");
        setSaving(true);
        const res = await fetch("/api/admin/apps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, name, provider, model }),
        });
        setSaving(false);
        if (!res.ok) {
          setErr(await res.text());
          return;
        }
        const d = await res.json();
        onCreated(d.id);
      }}
    >
      <h3 className="panel-title">Datos del nuevo agente</h3>
      <div className="grid2">
        <label>
          Identificador corto (slug)
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="mi-app"
            required
          />
        </label>
        <label>
          Nombre visible
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Asistente de Ventas"
            required
          />
        </label>
        <label>
          Proveedor
          <select
            value={provider}
            onChange={(e) => {
              const p = e.target.value as Provider;
              setProvider(p);
              setModel(MODEL_HINTS[p]);
            }}
          >
            <option value="anthropic">anthropic (Claude)</option>
            <option value="openai">openai</option>
          </select>
        </label>
        <label>
          Modelo
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            required
          />
        </label>
      </div>
      {err && <p className="err">{err}</p>}
      <div className="row-actions">
        <button type="submit" disabled={saving || cargandoDefectos}>
          {saving ? "Creando…" : "Crear agente"}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
