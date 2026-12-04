"use client";

import { abrirPreferenciasCookies } from "../admin/Cookies";

export function BotonPreferencias() {
  return (
    <button type="button" className="lg-btn" onClick={abrirPreferenciasCookies}>
      Preferencias de cookies
    </button>
  );
}
