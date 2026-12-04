"use client";

import type { OrbMood } from "../../../widget/AgentChat";
import { rostroDe, rutaFoto } from "@/lib/rostros";

/**
 * Cómo se ve un agente en el panel: su rostro (o el de por defecto si no
 * tiene uno guardado). Un solo componente para que la ficha, el menú lateral
 * y el resumen no se descuadren.
 */
export function CaraAgente({
  persona,
  accent,
  size,
  mood = "idle",
}: {
  persona?: string | null;
  accent: string;
  size: number;
  mood?: OrbMood;
}) {
  const aro = Math.max(2, Math.round(size / 28));
  return (
    <span
      className={`cara-agente ${mood !== "idle" ? "activa" : ""}`}
      style={{
        width: size,
        height: size,
        backgroundColor: accent,
        backgroundImage: `url("${rutaFoto(rostroDe(persona))}")`,
        boxShadow: `0 0 0 ${aro}px #fff, 0 0 0 ${aro * 2}px ${accent}, 0 ${size / 12}px ${size / 4}px rgba(20, 20, 60, 0.35)`,
      }}
      role="img"
      aria-label="Rostro del agente"
    />
  );
}
