"use client";

/**
 * Personas-agente ilustradas (SVG, sin imágenes externas).
 *
 * Cada agente de la web pública tiene cara: tono de piel, peinado, ropa y
 * accesorios propios. Son vectoriales, así que se ven nítidos a cualquier
 * tamaño y no pesan nada. Si algún día hay fotos, basta con cambiar
 * <Persona> por un <img> en Landing.tsx.
 */

import { useId } from "react";

export type Peinado = "corto" | "largo" | "rizado" | "mono" | "rapado" | "ondas";

export type RasgosPersona = {
  piel: string;
  pelo: string;
  peinado: Peinado;
  ropa: string;
  camisa?: string;
  gafas?: boolean;
  auriculares?: boolean;
  barba?: boolean;
  aretes?: boolean;
};

export type PersonaAgente = {
  id: string;
  nombre: string;
  color: string;
  rasgos: RasgosPersona;
  /** Foto con fondo transparente en /public. Sin foto = "Próximamente". */
  foto?: string;
};

/** Oscurece un color hex (sombras de piel, pliegues de ropa). */
function sombra(hex: string, f = 0.82): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f);
  const g = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}

function PeloAtras({ p, c }: { p: Peinado; c: string }) {
  switch (p) {
    case "largo":
      return <path d="M54 92 C48 16 152 16 146 92 L152 176 C128 190 72 190 48 176 Z" fill={c} />;
    case "ondas":
      return (
        <path
          d="M56 90 C50 18 150 18 144 90 C150 110 140 126 150 146 C156 160 142 172 132 168 L68 168 C58 172 44 160 50 146 C60 126 50 110 56 90 Z"
          fill={c}
        />
      );
    case "rizado":
      return (
        <g fill={c}>
          {[
            [62, 70, 20], [80, 52, 22], [100, 46, 23], [120, 52, 22], [138, 70, 20],
            [56, 94, 17], [144, 94, 17], [58, 116, 15], [142, 116, 15],
          ].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>
      );
    case "mono":
      return <circle cx="100" cy="30" r="18" fill={c} />;
    default:
      return null;
  }
}

function PeloDelante({ p, c }: { p: Peinado; c: string }) {
  switch (p) {
    case "corto":
      return (
        <path
          d="M60 92 C56 20 144 20 140 92 C138 74 126 62 108 62 C96 70 78 66 70 74 C64 80 62 86 60 92 Z"
          fill={c}
        />
      );
    case "rapado":
      return (
        <path d="M62 86 C62 28 138 28 138 86 C132 68 118 60 100 60 C82 60 68 68 62 86 Z" fill={c} opacity="0.92" />
      );
    case "largo":
      return (
        <path
          d="M60 98 C56 20 144 20 140 98 C132 70 112 60 92 64 C78 68 66 80 60 98 Z"
          fill={c}
        />
      );
    case "ondas":
      return (
        <path
          d="M60 96 C56 20 144 20 140 96 C136 76 124 66 112 64 C104 76 84 78 72 74 C66 80 62 88 60 96 Z"
          fill={c}
        />
      );
    case "rizado":
      return (
        <g fill={c}>
          {[[74, 64, 13], [90, 58, 13], [106, 58, 13], [122, 64, 13], [132, 76, 10], [66, 76, 10]].map(
            ([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
            ),
          )}
        </g>
      );
    case "mono":
      return (
        <path d="M60 92 C56 22 144 22 140 92 C134 70 120 60 100 60 C80 60 66 70 60 92 Z" fill={c} />
      );
  }
}

export function Persona({
  rasgos,
  size = 200,
  fondo,
  className,
}: {
  rasgos: RasgosPersona;
  size?: number;
  /** Color del halo detrás; sin él, fondo transparente. */
  fondo?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const r = rasgos;
  const pielSombra = sombra(r.piel, 0.86);
  const ropaSombra = sombra(r.ropa, 0.72);
  const camisa = r.camisa ?? "#e8ecf8";

  return (
    <svg
      className={className}
      width={size}
      height={size * 1.1}
      viewBox="0 0 200 220"
      role="img"
      aria-hidden
    >
      <defs>
        <linearGradient id={`ropa-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={r.ropa} />
          <stop offset="1" stopColor={ropaSombra} />
        </linearGradient>
        <radialGradient id={`cara-${uid}`} cx="0.45" cy="0.38" r="0.7">
          <stop offset="0" stopColor={r.piel} />
          <stop offset="1" stopColor={pielSombra} />
        </radialGradient>
        {fondo && (
          <radialGradient id={`halo-${uid}`} cx="0.5" cy="0.42" r="0.55">
            <stop offset="0" stopColor={fondo} stopOpacity="0.55" />
            <stop offset="1" stopColor={fondo} stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {fondo && <circle cx="100" cy="100" r="100" fill={`url(#halo-${uid})`} />}

      <PeloAtras p={r.peinado} c={r.pelo} />

      {/* Cuello y torso */}
      <path d="M86 126 h28 v30 c-8 6 -20 6 -28 0 z" fill={pielSombra} />
      <path d="M20 220 C24 176 58 154 100 152 C142 154 176 176 180 220 Z" fill={`url(#ropa-${uid})`} />
      <path d="M82 152 L100 184 L118 152 C112 150 88 150 82 152 Z" fill={camisa} />
      <path d="M82 152 L100 184 L92 220 L70 220 L76 170 Z" fill={ropaSombra} opacity="0.55" />
      <path d="M118 152 L100 184 L108 220 L130 220 L124 170 Z" fill={ropaSombra} opacity="0.55" />

      {/* Orejas y cabeza */}
      <ellipse cx="62" cy="98" rx="8" ry="11" fill={pielSombra} />
      <ellipse cx="138" cy="98" rx="8" ry="11" fill={pielSombra} />
      {r.aretes && (
        <>
          <circle cx="61" cy="112" r="3.2" fill="#fcd34d" />
          <circle cx="139" cy="112" r="3.2" fill="#fcd34d" />
        </>
      )}
      <ellipse cx="100" cy="94" rx="39" ry="47" fill={`url(#cara-${uid})`} />

      {r.barba && (
        <path
          d="M64 104 C66 140 86 144 100 144 C114 144 134 140 136 104 C130 122 118 128 100 128 C82 128 70 122 64 104 Z"
          fill={r.pelo}
          opacity="0.9"
        />
      )}

      <PeloDelante p={r.peinado} c={r.pelo} />

      {/* Cara */}
      <path d="M78 84 q8 -5 16 0" stroke={r.pelo} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M106 84 q8 -5 16 0" stroke={r.pelo} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <ellipse cx="86" cy="96" rx="4.2" ry="5" fill="#1b1f2e" />
      <ellipse cx="114" cy="96" rx="4.2" ry="5" fill="#1b1f2e" />
      <circle cx="87.4" cy="94.4" r="1.4" fill="#fff" />
      <circle cx="115.4" cy="94.4" r="1.4" fill="#fff" />
      <path d="M100 100 q-4 9 1 12" stroke={sombra(r.piel, 0.7)} strokeWidth="2" strokeLinecap="round" fill="none" />
      <ellipse cx="78" cy="110" rx="6" ry="3.5" fill="#f472b6" opacity="0.18" />
      <ellipse cx="122" cy="110" rx="6" ry="3.5" fill="#f472b6" opacity="0.18" />
      <path
        d="M89 118 q11 9 22 0"
        stroke={r.barba ? "#fbe4e4" : "#b4415b"}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {r.gafas && (
        <g stroke="#111827" strokeWidth="3" fill="rgba(147,197,253,0.12)">
          <rect x="72" y="86" width="24" height="19" rx="7" />
          <rect x="104" y="86" width="24" height="19" rx="7" />
          <path d="M96 94 h8" fill="none" />
        </g>
      )}

      {r.auriculares && (
        <g>
          <path d="M58 96 C56 14 144 14 142 96" stroke="#1f2937" strokeWidth="6" fill="none" strokeLinecap="round" />
          <rect x="50" y="88" width="14" height="24" rx="6" fill="#1f2937" />
          <rect x="136" y="88" width="14" height="24" rx="6" fill="#1f2937" />
          <path d="M57 110 C60 128 72 132 86 128" stroke="#1f2937" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <circle cx="88" cy="128" r="4" fill="#7c3aed" />
        </g>
      )}
    </svg>
  );
}

/**
 * El elenco de la web pública: son rostros, no puestos. Ningún agente tiene
 * un área fija; cada uno aprende los procesos que se le enseñen.
 */
export const ELENCO: PersonaAgente[] = [
  {
    id: "valeria",
    nombre: "Valeria",
    color: "#ec4899",
    foto: "/agentes/valeria.webp",
    rasgos: { piel: "#e0a98a", pelo: "#2b1a14", peinado: "ondas", ropa: "#3b2fd0", camisa: "#f4f1ff", aretes: true },
  },
  {
    id: "gael",
    nombre: "Gael",
    color: "#22c55e",
    foto: "/agentes/gael.webp",
    rasgos: { piel: "#c98e6a", pelo: "#1c1410", peinado: "corto", ropa: "#0f766e", barba: true },
  },
  {
    id: "sofia",
    nombre: "Sofía",
    color: "#8b5cf6",
    foto: "/agentes/sofia.webp",
    rasgos: { piel: "#f1c7a8", pelo: "#a0522d", peinado: "largo", ropa: "#6d28d9", auriculares: true },
  },
  {
    id: "shawn",
    nombre: "Shawn",
    foto: "/agentes/shawn.webp",
    color: "#f59e0b",
    rasgos: { piel: "#8d5a3b", pelo: "#111111", peinado: "rapado", ropa: "#1e293b", camisa: "#fde68a", gafas: true },
  },
  {
    id: "camila",
    nombre: "Camila",
    color: "#3b82f6",
    foto: "/agentes/camila.webp",
    rasgos: { piel: "#6b3f2a", pelo: "#160e0a", peinado: "rizado", ropa: "#1d4ed8", aretes: true },
  },
  {
    id: "lucas",
    nombre: "Lucas",
    color: "#06b6d4",
    rasgos: { piel: "#f0c3a0", pelo: "#d6a35c", peinado: "mono", ropa: "#0e7490", gafas: true },
  },
];
