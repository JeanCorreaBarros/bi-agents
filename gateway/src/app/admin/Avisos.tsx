"use client";

/**
 * Confirmaciones y notificaciones del panel, sin usar las del navegador.
 *
 * `confirm()` y `alert()` sacan una ventana del sistema: fea, imposible de
 * maquetar, con el dominio en el título ("localhost:3000 dice…") y bloqueando
 * la página entera. Aquí se sustituyen por un diálogo y unos avisos propios.
 *
 * Se usan desde cualquier sitio, sin pasar props:
 *
 *   if (!(await confirmar({ titulo: "¿Quitar la herramienta?" }))) return;
 *   avisar("Herramienta quitada");
 *
 * `<AvisosHost/>` se monta UNA vez, en la raíz del panel.
 */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/* ---------------------------------------------------------------------------
   Canal entre las funciones sueltas y el componente que pinta

   Las funciones se llaman desde cualquier parte, así que no pueden ser hooks.
   Se guarda quién está escuchando y se le avisa; si nadie escucha (host sin
   montar), `confirmar` deja pasar la acción en vez de bloquearla en silencio.
   --------------------------------------------------------------------------- */

export type OpcionesConfirmar = {
  titulo: string;
  detalle?: string;
  /** Texto del botón que confirma. */
  aceptar?: string;
  /** Marca la acción como destructiva (botón rojo). */
  peligro?: boolean;
};

type Peticion = OpcionesConfirmar & { resolver: (ok: boolean) => void };
export type Aviso = { id: number; texto: string; tipo: "ok" | "error" };

let pedirConfirmacion: ((p: Peticion) => void) | null = null;
let empujarAviso: ((a: Aviso) => void) | null = null;
let siguienteId = 1;

export function confirmar(opciones: OpcionesConfirmar): Promise<boolean> {
  if (!pedirConfirmacion) return Promise.resolve(true);
  return new Promise((resolver) => {
    pedirConfirmacion!({ ...opciones, resolver });
  });
}

export function avisar(texto: string, tipo: "ok" | "error" = "ok") {
  empujarAviso?.({ id: siguienteId++, texto, tipo });
}

/* ---------------------------------------------------------------------------
   El componente que lo pinta todo
   --------------------------------------------------------------------------- */

export function AvisosHost() {
  const [peticion, setPeticion] = useState<Peticion | null>(null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
    pedirConfirmacion = setPeticion;
    empujarAviso = (a) => {
      setAvisos((prev) => [...prev, a]);
      // Los avisos se van solos: son confirmación de algo que ya pasó, no
      // información que haya que leer con calma.
      setTimeout(() => {
        setAvisos((prev) => prev.filter((x) => x.id !== a.id));
      }, 4000);
    };
    return () => {
      pedirConfirmacion = null;
      empujarAviso = null;
    };
  }, []);

  function responder(ok: boolean) {
    peticion?.resolver(ok);
    setPeticion(null);
  }

  // Escape cancela: es lo que espera cualquiera delante de un diálogo.
  useEffect(() => {
    if (!peticion) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") responder(false);
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peticion]);

  if (!montado) return null;

  return createPortal(
    <>
      {peticion && (
        <div
          className="conf-fondo"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            // Solo cierra si el clic fue en el fondo, no dentro del diálogo.
            if (e.target === e.currentTarget) responder(false);
          }}
        >
          <div className="conf-caja">
            <h3 className="conf-titulo">{peticion.titulo}</h3>
            {peticion.detalle && (
              <p className="conf-detalle">{peticion.detalle}</p>
            )}
            <div className="conf-botones">
              <button className="conf-cancelar" onClick={() => responder(false)}>
                Cancelar
              </button>
              <button
                className={`conf-aceptar ${peticion.peligro ? "peligro" : ""}`}
                onClick={() => responder(true)}
                autoFocus
              >
                {peticion.aceptar ?? "Aceptar"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso-toast ${a.tipo}`}>
            <span aria-hidden>{a.tipo === "ok" ? "✓" : "!"}</span>
            {a.texto}
          </div>
        ))}
      </div>
    </>,
    document.body,
  );
}
