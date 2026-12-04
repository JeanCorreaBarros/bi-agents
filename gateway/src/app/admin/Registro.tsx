"use client";

/**
 * Formulario "Crear cuenta" del acceso público.
 *
 * La cuenta queda pendiente: un propietario la activa en
 * Configuración → Usuarios. Así nadie de fuera entra al panel solo por
 * registrarse (ver /api/admin/registro).
 */

import { useState, type FormEvent } from "react";

type Props = {
  onVolver: () => void;
  /** Cuenta creada: vuelve al acceso con el usuario escrito y un aviso. */
  onCreada: (usuario: string, aviso: string) => void;
};

export function Registro({ onVolver, onCreada }: Props) {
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
        body: JSON.stringify({ name: nombre, username: usuario, email, password: clave }),
      });
      if (!r.ok) {
        setError((await r.text()) || "No se pudo crear la cuenta.");
        return;
      }
      const d = (await r.json()) as { username: string; pendiente: boolean };
      onCreada(
        d.username,
        d.pendiente
          ? "Cuenta creada. Un administrador debe activarla antes de que puedas entrar."
          : "Cuenta creada. Ya puedes iniciar sesión.",
      );
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="login-caja">
      <h1>Crear cuenta</h1>
      <p className="login-sub">Regístrate para acceder al panel de tus agentes.</p>

      <form onSubmit={crear}>
        <label className="login-campo">
          <div className="login-campo-label">Nombre</div>
          <span className="login-input-wrap">
            <input
              type="text"
              placeholder="Tu nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="name"
              required
              autoFocus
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
            "Crear cuenta"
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
