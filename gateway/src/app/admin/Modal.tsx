"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Ventana modal reutilizable.
 *
 * Se monta en <body> con un portal: dentro del panel hay elementos con
 * `backdrop-filter` (la barra superior), y eso rompe el `position: fixed`
 * de cualquier hijo, dejando la ventana descolocada.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  onSubmit,
  submitLabel = "Guardar",
  submitting,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  submitLabel?: string;
  submitting?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}) {
  // Cerrar con Escape y bloquear el desplazamiento del fondo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previo;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className={`modal ${wide ? "modal-wide" : ""}`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
      >
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="modal-sub">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M18 6 6 18M6 6l12 12"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="modal-body">{children}</div>

        <div className="modal-foot">
          <button type="button" className="ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={submitting}>
            {submitting ? "Guardando…" : submitLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
