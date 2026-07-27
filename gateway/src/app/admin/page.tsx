"use client";

import { useCallback, useEffect, useState } from "react";
import { AgentOrb } from "../../../widget/AgentChat";
import { AppDashboard } from "./AppDashboard";
import { ProfileMenu } from "./ProfileMenu";
import { AdminLoader } from "./Loader";
import { type AppRow, type Provider, MODEL_HINTS } from "./types";
import "./admin.css";

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [apps, setApps] = useState<AppRow[]>([]);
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
    setSelected((prev) => prev ?? d.apps[0]?.id ?? null);

    fetch("/api/admin/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => h && setAvisos(h.avisos))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setLoginErr("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      setLoginErr("Contraseña incorrecta");
      return;
    }
    setPassword("");
    await load();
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
      <div className="admin-login-wrap">
        <div className="login-card">
          <div style={{ display: "flex", justifyContent: "center" }}>
            <AgentOrb size={82} accent="#363a52" mood="idle" />
          </div>
          <h1 style={{ marginTop: 14 }}>Panel de agentes</h1>
          <p className="muted" style={{ marginBottom: 18 }}>
            Acceso restringido
          </p>
          <form className="login" onSubmit={login}>
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <button type="submit">Entrar</button>
          </form>
          {loginErr && <p className="err">{loginErr}</p>}
        </div>
      </div>
    );
  }

  const app = apps.find((a) => a.id === selected) ?? null;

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
          <AgentOrb size={34} accent="#363a52" mood="idle" />
          <div>
            <div className="brand-name">Agentes</div>
            <div className="brand-sub">{apps.length} configurados</div>
          </div>
        </div>

        <div className="side-label">Tus agentes</div>
        <nav className="side-nav">
          {apps.map((a) => {
            const hasKey = a.keys.includes(a.provider);
            return (
              <button
                key={a.id}
                className={`side-item ${selected === a.id ? "active" : ""}`}
                onClick={() => {
                  setSelected(a.id);
                  setCreando(false);
                  setMenu(false);
                }}
              >
                {/* cada agente con su propio orbe, en su color */}
                <span className="side-orb">
                  <AgentOrb size={30} accent={a.accentColor} mood="idle" />
                </span>
                <span className="side-item-text">
                  <span className="side-item-name">{a.name}</span>
                  <span className="side-item-sub">
                    {a.provider}
                    {a.active ? "" : " · desactivado"}
                    {hasKey ? "" : " · sin clave"}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <button
          className={`side-new ${creando ? "active" : ""}`}
          onClick={() => {
            setCreando(true);
            setMenu(false);
          }}
        >
          + Nuevo agente
        </button>

        <a className="side-docs" href="/admin/docs/README">
          📖 Documentación
        </a>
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
              {creando ? "Nuevo agente" : (app?.name ?? "Panel")}
            </h1>
            {!creando && app && (
              <div className="topbar-sub">
                {app.provider} · {app.model}
              </div>
            )}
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

          {creando ? (
            <NewApp
              onCancel={() => setCreando(false)}
              onCreated={async (id) => {
                setCreando(false);
                await load();
                setSelected(id);
              }}
            />
          ) : app ? (
            <AppDashboard app={app} onChange={load} />
          ) : (
            <div className="empty-state">
              <AgentOrb size={96} accent="#363a52" mood="sleeping" />
              <h2>Aún no hay agentes</h2>
              <p className="muted">Crea el primero para empezar.</p>
              <button onClick={() => setCreando(true)}>+ Nuevo agente</button>
            </div>
          )}
        </div>
      </div>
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
        <button type="submit" disabled={saving}>
          {saving ? "Creando…" : "Crear agente"}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
