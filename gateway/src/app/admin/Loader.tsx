"use client";

import { AgentOrb } from "../../../widget/AgentChat";

/**
 * Pantalla de carga de verificación de sesión.
 *
 * Se muestra únicamente mientras se comprueba si hay una sesión activa.
 * Usa el mismo fondo oscuro que el lado izquierdo del login para no
 * revelar el dashboard antes de tiempo.
 */
export function AdminLoader() {
  return (
    <div className="loader-auth-screen">
      <div className="loader-auth-glow" aria-hidden />
      <div className="loader-auth-content">
        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', marginBottom: '16px' }}>
          <AgentOrb size={80} accent="#8b5cf6" mood="talking" />
          <AgentOrb size={80} accent="#ec4899" mood="chatting" />
        </div>
        <p className="loader-auth-text">Verificando sesión…</p>
        <div className="loader-auth-dots">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
