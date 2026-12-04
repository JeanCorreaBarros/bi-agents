"use client";

import React from "react";
import { AgentOrb } from "../../../widget/AgentChat";

export type IsometricAgent = {
  id: string;
  name: string;
  role: string;
  accent: string;
  statusText: string;
  position: { top: string; left: string };
  size: number;
  mood: "idle" | "happy" | "thinking" | "talking" | "sleeping";
  showBubble?: boolean;
};

/**
 * 20 Agentes viviendo dentro de una Habitación Isométrica (Estilo Sala Habbo Hotel)
 */
const ISOMETRIC_AGENTS: IsometricAgent[] = [
  // --- Zona 1: Escritorio de Desarrollo & Servidores (Arriba Izquierda) ---
  {
    id: "dev-1",
    name: "Dev Lead",
    role: "Desarrollo",
    accent: "#a855f7",
    statusText: "💻 Compilando Next.js...",
    position: { top: "18%", left: "18%" },
    size: 52,
    mood: "talking",
    showBubble: true,
  },
  {
    id: "dev-2",
    name: "Code Assistant",
    role: "Desarrollo",
    accent: "#38bdf8",
    statusText: "⚡ Refactorizando API...",
    position: { top: "26%", left: "28%" },
    size: 44,
    mood: "happy",
    showBubble: true,
  },

  // --- Zona 2: Área de Camas & Descanso (Arriba Centro/Derecha) ---
  {
    id: "bed-1",
    name: "Night Watch",
    role: "Descanso",
    accent: "#94a3b8",
    statusText: "z Z z...",
    position: { top: "15%", left: "62%" },
    size: 46,
    mood: "sleeping",
    showBubble: true,
  },
  {
    id: "bed-2",
    name: "Puff Idle",
    role: "Descanso",
    accent: "#64748b",
    statusText: "z Z z...",
    position: { top: "34%", left: "76%" },
    size: 40,
    mood: "sleeping",
    showBubble: true,
  },

  // --- Zona 3: Mesa de Reuniones / Lounge de Café (Centro) ---
  {
    id: "meet-1",
    name: "Product Owner",
    role: "Reunión",
    accent: "#f59e0b",
    statusText: "☕ Tomando café...",
    position: { top: "42%", left: "42%" },
    size: 54,
    mood: "talking",
    showBubble: true,
  },
  {
    id: "meet-2",
    name: "UX Specialist",
    role: "Reunión",
    accent: "#ec4899",
    statusText: "💡 ¿Revisamos el pitch?",
    position: { top: "48%", left: "54%" },
    size: 48,
    mood: "happy",
    showBubble: true,
  },
  {
    id: "meet-3",
    name: "Scrum Bot",
    role: "Reunión",
    accent: "#10b981",
    statusText: "📋 Sprint al 95%",
    position: { top: "52%", left: "44%" },
    size: 46,
    mood: "idle",
  },

  // --- Zona 4: Soporte & Customer Success (Medio Izquierda) ---
  {
    id: "sup-1",
    name: "Support Chief",
    role: "Soporte",
    accent: "#3b82f6",
    statusText: "⚡ Ticket #402 resuelto",
    position: { top: "40%", left: "16%" },
    size: 50,
    mood: "talking",
    showBubble: true,
  },
  {
    id: "sup-2",
    name: "Chat Ops",
    role: "Soporte",
    accent: "#06b6d4",
    statusText: "💬 Ayudando al usuario",
    position: { top: "50%", left: "24%" },
    size: 42,
    mood: "happy",
  },

  // --- Zona 5: Rack de Servidores & Data Center (Arriba Derecha Wall) ---
  {
    id: "sys-1",
    name: "SysAdmin",
    role: "Infra",
    accent: "#f43f5e",
    statusText: "🖥️ Uptime 99.99%",
    position: { top: "12%", left: "82%" },
    size: 48,
    mood: "talking",
    showBubble: true,
  },
  {
    id: "sys-2",
    name: "Database Bot",
    role: "Infra",
    accent: "#e11d48",
    statusText: "📊 DB Sync OK",
    position: { top: "24%", left: "88%" },
    size: 42,
    mood: "idle",
  },

  // --- Zona 6: Sofá Lounge & Ventas/CRM (Abajo Izquierda) ---
  {
    id: "sofa-1",
    name: "Sales Director",
    role: "Ventas",
    accent: "#8b5cf6",
    statusText: "✨ Cierre de $25k",
    position: { top: "68%", left: "18%" },
    size: 56,
    mood: "happy",
    showBubble: true,
  },
  {
    id: "sofa-2",
    name: "Leads Sync",
    role: "CRM",
    accent: "#fbbf24",
    statusText: "📞 Agendando demo",
    position: { top: "76%", left: "28%" },
    size: 44,
    mood: "talking",
    showBubble: true,
  },

  // --- Zona 7: Pantalla Gigante TV / Gamer Lounge (Abajo Derecha) ---
  {
    id: "tv-1",
    name: "Gamer Agent",
    role: "Relax",
    accent: "#84cc16",
    statusText: "🎮 Pausa activa",
    position: { top: "70%", left: "70%" },
    size: 52,
    mood: "happy",
    showBubble: true,
  },
  {
    id: "tv-2",
    name: "Stream Bot",
    role: "Relax",
    accent: "#14b8a6",
    statusText: "🍿 Viendo métricas",
    position: { top: "78%", left: "80%" },
    size: 42,
    mood: "idle",
  },

  // --- Zona 8: Recepción de Entrada (Abajo Centro) ---
  {
    id: "rec-1",
    name: "Greeter AI",
    role: "Recepción",
    accent: "#6d5efc",
    statusText: "👋 ¡Bienvenido a Bi-Agents!",
    position: { top: "82%", left: "48%" },
    size: 54,
    mood: "talking",
    showBubble: true,
  },
  {
    id: "rec-2",
    name: "Security Guard",
    role: "Seguridad",
    accent: "#7c3aed",
    statusText: "🛡️ Firewall activo",
    position: { top: "74%", left: "56%" },
    size: 44,
    mood: "idle",
  },

  // --- Agentes de IA Model Cores (Claude & OpenAI) ---
  {
    id: "core-1",
    name: "Claude 3.5",
    role: "IA Core",
    accent: "#a855f7",
    statusText: "🤖 Claude en línea",
    position: { top: "30%", left: "52%" },
    size: 48,
    mood: "talking",
  },
  {
    id: "core-2",
    name: "GPT-4o",
    role: "IA Core",
    accent: "#0284c7",
    statusText: "✨ GPT-4o respondiendo",
    position: { top: "60%", left: "62%" },
    size: 46,
    mood: "happy",
  },
  {
    id: "mkt-1",
    name: "Growth Master",
    role: "Mkt",
    accent: "#f97316",
    statusText: "🚀 Campaña viral",
    position: { top: "62%", left: "34%" },
    size: 44,
    mood: "thinking",
  },
];

export function TalkingAgentOrbs() {
  return (
    <div className="isometric-room-container" aria-hidden="true">
      {/* --- Paredes & Fondo Isométrico --- */}
      <div className="iso-wall iso-wall-left" />
      <div className="iso-wall iso-wall-right" />
      <div className="iso-floor-grid" />

      {/* --- Elementos de Cuadro/Posters en la Pared --- */}
      <div className="iso-poster poster-bivoo">Bi-Agents AI Room</div>
      <div className="iso-window">
        <div className="window-stars" />
      </div>
      <div className="iso-poster poster-deer">🦌</div>

      {/* --- Muebles Isométricos (Habbo Style Furniture) --- */}
      {/* Escritorio de Desarrollo (Arriba Izquierda) */}
      <div className="iso-furniture iso-desk-dev">
        <div className="desk-top" />
        <div className="screen-glow">💻</div>
      </div>

      {/* Camas / Zona de Descanso (Arriba Centro) */}
      <div className="iso-furniture iso-bed-1">
        <div className="pillow" />
        <div className="blanket" />
      </div>

      {/* Puff / Silla Cómoda */}
      <div className="iso-furniture iso-beanbag">🛋️</div>

      {/* Mesa de Reuniones & Estación de Café (Centro) */}
      <div className="iso-furniture iso-coffee-table">
        <div className="table-top" />
        <span className="mug">☕</span>
      </div>

      {/* Racks de Servidores Data Center (Arriba Derecha) */}
      <div className="iso-furniture iso-server-rack">
        <div className="server-lights" />
        <span className="rack-label">DATACENTER</span>
      </div>

      {/* Pantalla TV Gamer (Abajo Derecha) */}
      <div className="iso-furniture iso-giant-tv">
        <div className="tv-screen">📺 BI-VOO LIVE METRICS</div>
      </div>

      {/* Planta Decorativa */}
      <div className="iso-furniture iso-plant">🪴</div>

      {/* --- Comunidad de 20 Orbes viviendo en la habitación --- */}
      {ISOMETRIC_AGENTS.map((agent) => (
        <div
          key={agent.id}
          className="iso-agent-node"
          style={{ top: agent.position.top, left: agent.position.left }}
        >
          {/* Sombras bajo los orbes en el piso isométrico */}
          <div className="orb-iso-shadow" />

          {/* Bocadillo de Diálogo Estilo Habbo Hotel */}
          {agent.showBubble && (
            <div
              className="habbo-speech-bubble"
              style={{
                borderColor: `${agent.accent}77`,
                boxShadow: `0 6px 18px ${agent.accent}44`,
              }}
            >
              <span className="habbo-bubble-text">{agent.statusText}</span>
              <div
                className="habbo-bubble-tail"
                style={{ borderTopColor: "rgba(15, 17, 35, 0.92)" }}
              />
            </div>
          )}

          {/* Orbe del Agente */}
          <div
            className="orb-avatar-wrap"
            style={{ boxShadow: `0 0 22px ${agent.accent}55` }}
          >
            <AgentOrb size={agent.size} accent={agent.accent} mood={agent.mood} />
          </div>
        </div>
      ))}
    </div>
  );
}
