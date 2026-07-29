"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";

type Profile = {
  name: string;
  email: string;
  passwordSet: boolean;
  /** Dirección pública guardada en el panel (vacío = se deduce sola). */
  publicUrl?: string;
  /** La del entorno, solo para enseñarla como referencia. */
  publicUrlEntorno?: string;
};

export function ProfileMenu({ onLogout }: { onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const cargar = () =>
    fetch("/api/admin/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setProfile(d))
      .catch(() => {});

  useEffect(() => {
    cargar();
  }, []);

  useEffect(() => {
    if (!open) return;
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [open]);

  const nombre = profile?.name ?? "Administrador";
  const inicial = nombre.charAt(0).toUpperCase();

  return (
    <>
      <div className="profile-wrap" ref={ref}>
        <button
          className="profile-btn"
          onClick={() => setOpen((v) => !v)}
          aria-label="Menú de perfil"
        >
          <span className="profile-avatar">{inicial}</span>
          <span className="profile-name">{nombre}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M6 9l6 6 6-6"
              stroke="#6b6d78"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {open && (
          <div className="profile-menu">
            <div className="profile-menu-head">
              <div className="profile-avatar lg">{inicial}</div>
              <div style={{ minWidth: 0 }}>
                <div className="profile-menu-name">{nombre}</div>
                {profile?.email && (
                  <div className="profile-menu-mail">{profile.email}</div>
                )}
              </div>
            </div>

            <div className="profile-grupo">
              <button
                className="profile-item"
                onClick={() => {
                  setOpen(false);
                  setModal(true);
                }}
              >
                <IconoUsuario />
                <span>
                  Editar perfil
                  <em>Nombre, correo y contraseña</em>
                </span>
              </button>

              <a className="profile-item" href="/admin/docs/README">
                <IconoLibro />
                <span>
                  Documentación
                  <em>Guías de uso del panel</em>
                </span>
              </a>
            </div>

            <button className="profile-item danger" onClick={onLogout}>
              <IconoSalir />
              <span>Cerrar sesión</span>
            </button>
          </div>
        )}
      </div>

      {modal && profile && (
        <ProfileModal
          profile={profile}
          onClose={() => setModal(false)}
          onSaved={() => {
            cargar();
            setModal(false);
          }}
        />
      )}
    </>
  );
}

/* ---------- iconos ----------
   `currentColor` a propósito: así el icono cambia de color con el texto en
   :hover y en la opción de cerrar sesión, sin duplicar reglas. */

const svg = {
  width: 17,
  height: 17,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IconoUsuario() {
  return (
    <svg {...svg}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

function IconoLibro() {
  return (
    <svg {...svg}>
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5.5A1.5 1.5 0 0 1 4 16.5z" />
      <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h4.5a1.5 1.5 0 0 0 1.5-1.5z" />
    </svg>
  );
}

function IconoSalir() {
  return (
    <svg {...svg}>
      <path d="M15 17l5-5-5-5" />
      <path d="M20 12H9" />
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
    </svg>
  );
}

/* ---------- ventana de edición ---------- */

function ProfileModal({
  profile,
  onClose,
  onSaved,
}: {
  profile: Profile;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [publicUrl, setPublicUrl] = useState(profile.publicUrl ?? "");
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [err, setErr] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setErr("");

    const cambiaPassword = Boolean(nueva);
    if (cambiaPassword && nueva !== repetir) {
      setErr("Las contraseñas nuevas no coinciden.");
      return;
    }

    setGuardando(true);
    const res = await fetch("/api/admin/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        publicUrl,
        ...(cambiaPassword
          ? { currentPassword: actual, newPassword: nueva }
          : {}),
      }),
    });
    setGuardando(false);

    if (!res.ok) {
      setErr(await res.text());
      return;
    }
    onSaved();
  }

  return (
    <Modal
      title="Perfil del administrador"
      subtitle="Tus datos y la contraseña de acceso al panel."
      submitLabel="Guardar cambios"
      submitting={guardando}
      onClose={onClose}
      onSubmit={guardar}
    >
      <>
        <label>
          Nombre
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Correo (opcional)
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
          />
        </label>

        <div className="modal-sep">
          <span>Dirección del gateway</span>
        </div>

        <label>
          Dirección pública (opcional)
          <input
            value={publicUrl}
            onChange={(e) => setPublicUrl(e.target.value)}
            placeholder={
              profile.publicUrlEntorno || "https://agente.tu-dominio.com"
            }
          />
        </label>
        <p className="hint" style={{ marginTop: 0 }}>
          Con esto se arman los enlaces de descarga de los archivos que genera
          el agente.{" "}
          {profile.publicUrlEntorno
            ? `Si lo dejas vacío se usa la del servidor (${profile.publicUrlEntorno}).`
            : "Si lo dejas vacío se deduce sola de la dirección por la que entras, así que normalmente no hace falta tocarlo."}
        </p>

        <div className="modal-sep">
          <span>Cambiar contraseña</span>
        </div>

        {!profile.passwordSet && (
          <p className="hint" style={{ marginTop: 0 }}>
            Ahora mismo se usa la contraseña del archivo <code>.env</code>. Al
            establecer una aquí, pasará a guardarse cifrada en la base de datos.
          </p>
        )}

        <label>
          Contraseña actual
          <input
            type="password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <div className="grid2">
          <label>
            Nueva contraseña
            <input
              type="password"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              autoComplete="new-password"
              minLength={8}
            />
          </label>
          <label>
            Repetir nueva
            <input
              type="password"
              value={repetir}
              onChange={(e) => setRepetir(e.target.value)}
              autoComplete="new-password"
            />
          </label>
        </div>
        <p className="hint" style={{ marginTop: 0 }}>
          Deja la contraseña en blanco si solo quieres cambiar el nombre.
          Mínimo 8 caracteres.
        </p>

        {err && <p className="err">{err}</p>}
      </>
    </Modal>
  );
}
