"use client";

/**
 * Formulario "Crear cuenta" del acceso público.
 *
 * Cada registro crea una EMPRESA nueva con su propietario (ver
 * /api/admin/registro) y entra directo a su panel, vacío y aislado del resto.
 */

import { useState, type FormEvent } from "react";

type Props = {
  onVolver: () => void;
  /** Empresa creada y sesión iniciada: entra al panel. */
  onCreada: () => void;
};

export function Registro({ onVolver, onCreada }: Props) {
  const [empresa, setEmpresa] = useState("");
  const [nombre, setNombre] = useState("");
  const [usuario, setUsuario] = useState("");
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function crear(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (clave !== clave2) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setEnviando(true);
    try {
      const r = await fetch("/api/admin/registro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ empresa, name: nombre, username: usuario, email, password: clave }),
      });
      if (!r.ok) {
        setError((await r.text()) || "No se pudo crear la cuenta.");
        return;
      }
      onCreada();
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="login-caja">
      <h1>Crea tu empresa</h1>
      <p className="login-sub">Tu espacio privado de agentes. Empiezas con una prueba gratis.</p>

      <form onSubmit={crear}>
        <label className="login-campo">
          <div className="login-campo-label">Empresa</div>
          <span className="login-input-wrap">
            <input
              type="text"
              placeholder="Nombre de tu empresa"
              value={empresa}
              onChange={(e) => setEmpresa(e.target.value)}
              autoComplete="organization"
              required
              autoFocus
            />
          </span>
        </label>

        <label className="login-campo">
          <div className="login-campo-label">Tu nombre</div>
          <span className="login-input-wrap">
            <input
              type="text"
              placeholder="Tu nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="name"
              required
            />
          </span>
        </label>

        <div className="login-fila2">
          <label className="login-campo">
            <div className="login-campo-label">Usuario</div>
            <span className="login-input-wrap">
              <input
                type="text"
                placeholder="ej. ana.gomez"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                autoComplete="username"
                required
              />
            </span>
          </label>
          <label className="login-campo">
            <div className="login-campo-label">Correo (opcional)</div>
            <span className="login-input-wrap">
              <input
                type="email"
                placeholder="tu@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </span>
          </label>
        </div>

        <label className="login-campo">
          <div className="login-campo-label">Contraseña</div>
          <span className="login-input-wrap">
            <input
              type={verClave ? "text" : "password"}
              placeholder="Mínimo 8 caracteres"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <button
              type="button"
              className="login-ojo"
              onClick={() => setVerClave((v) => !v)}
              aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </span>
        </label>

        <label className="login-campo">
          <div className="login-campo-label">Repite la contraseña</div>
          <span className="login-input-wrap">
            <input
              type={verClave ? "text" : "password"}
              placeholder="Escríbela otra vez"
              value={clave2}
              onChange={(e) => setClave2(e.target.value)}
              autoComplete="new-password"
              required
            />
          </span>
        </label>

        {error && <p className="err login-err">{error}</p>}

        <button type="submit" className="login-entrar" disabled={enviando} aria-busy={enviando}>
          {enviando ? (
            <>
              <span className="login-spinner" aria-hidden />
              Creando…
            </>
          ) : (
            "Crear empresa"
          )}
        </button>
      </form>

      <p className="login-alt">
        ¿Ya tienes cuenta?{" "}
        <button type="button" onClick={onVolver}>
          Inicia sesión
        </button>
      </p>
    </div>
  );
}
