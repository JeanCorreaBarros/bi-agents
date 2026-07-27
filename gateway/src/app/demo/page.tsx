"use client";

/**
 * Demo del widget. Simula una "app host": renderiza <AgentChat/> apuntando
 * al proxy demo interno, y permite disparar eventos para ver la proactividad
 * (F4) en acción.
 */

import { useEffect, useState } from "react";
import { AgentChat } from "../../../widget/AgentChat";

type AppInfo = { slug: string; name: string; provider: string; model: string };

// Sesión fija para el demo: así el evento se dirige a este mismo chat.
const DEMO_SESSION = "demo-session";

export default function DemoPage() {
  const [apps, setApps] = useState<AppInfo[]>([]);
  const [slug, setSlug] = useState("");
  const [eventType, setEventType] = useState("");
  const [payload, setPayload] = useState('{ "detalle": "ejemplo" }');
  const [result, setResult] = useState<string>("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetch("/api/apps")
      .then((r) => r.json())
      .then((d: { apps: AppInfo[] }) => {
        setApps(d.apps);
        if (d.apps[0]) setSlug(d.apps[0].slug);
      })
      .catch(() => {});
  }, []);

  const current = apps.find((a) => a.slug === slug);

  async function fireEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!current || !eventType.trim()) return;
    setSending(true);
    setResult("");
    try {
      let parsed: unknown = {};
      try {
        parsed = JSON.parse(payload);
      } catch {
        setResult("⚠️ El payload no es JSON válido");
        setSending(false);
        return;
      }
      const res = await fetch(`/api/agent-demo/event?slug=${current.slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: eventType.trim(),
          payload: parsed,
          sessionKey: DEMO_SESSION,
        }),
      });
      const d = await res.json().catch(() => null);
      setResult(
        d
          ? `${d.outcome}${d.detail ? " — " + d.detail : ""}${
              d.delivered !== undefined ? ` (entregado a ${d.delivered} chat/s)` : ""
            }`
          : `HTTP ${res.status}`,
      );
    } catch (err) {
      setResult("Error: " + String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "40px 20px 80px" }}>
      <h1 style={{ fontSize: 22, marginBottom: 6 }}>Demo del widget</h1>
      <p style={{ color: "#6b6d78", marginBottom: 24, lineHeight: 1.5 }}>
        Esto simula una app tuya con el chat incrustado. El botón flotante
        (abajo a la derecha) es el widget <code>&lt;AgentChat/&gt;</code>. El
        token nunca llega al navegador; lo inyecta el proxy en el servidor.
      </p>

      <label style={{ color: "#6b6d78", fontSize: 13 }}>
        App a mostrar:{" "}
        <select
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          style={S.select}
        >
          {apps.map((a) => (
            <option key={a.slug} value={a.slug}>
              {a.name}
            </option>
          ))}
        </select>
      </label>

      {current && (
        <p style={{ color: "#6b6d78", fontSize: 13, marginTop: 12 }}>
          Proveedor de esta app: <b>{current.provider}</b> · {current.model}
        </p>
      )}

      {/* --- Simulador de eventos (F4) --- */}
      <div style={S.card}>
        <h2 style={S.cardTitle}>Simular un evento de la app</h2>
        <p style={S.cardHint}>
          Así avisaría tu app al gateway. Si hay una <b>regla activa</b> para ese
          tipo de evento (configúrala en <code>/admin</code> → Proactividad) y
          pasó la espera mínima, el agente decidirá si recomendar algo — y la
          sugerencia aparecerá sola en el chat.
        </p>

        <form onSubmit={fireEvent}>
          <label style={S.label}>
            Tipo de evento
            <input
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              placeholder="carrito_abandonado"
              style={S.input}
              required
            />
          </label>
          <label style={S.label}>
            Payload (JSON)
            <textarea
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              rows={4}
              spellCheck={false}
              style={{ ...S.input, fontFamily: "monospace", fontSize: 12.5 }}
            />
          </label>
          <button type="submit" disabled={sending || !eventType.trim()} style={S.button}>
            {sending ? "Enviando…" : "Disparar evento"}
          </button>
        </form>

        {result && <p style={S.result}>{result}</p>}
      </div>

      {current && (
        <AgentChat
          key={current.slug} // remonta al cambiar de app (resetea el chat)
          endpoint={`/api/agent-demo?slug=${current.slug}`}
          sessionKey={DEMO_SESSION}
          greeting="¡Hola! ¿En qué te puedo ayudar?"
        />
      )}
    </div>
  );
}

const S: Record<string, React.CSSProperties> = {
  select: {
    background: "#fff",
    color: "#1a1b23",
    border: "1px solid #e7e7ec",
    borderRadius: 10,
    padding: "8px 10px",
    fontSize: 14,
  },
  card: {
    marginTop: 28,
    background: "#fff",
    border: "1px solid #e7e7ec",
    borderRadius: 16,
    padding: 20,
    boxShadow: "0 6px 22px rgba(20, 20, 50, 0.06)",
  },
  cardTitle: { fontSize: 16, margin: "0 0 6px" },
  cardHint: {
    fontSize: 13,
    color: "#6b6d78",
    lineHeight: 1.5,
    margin: "0 0 16px",
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: 5,
    fontSize: 12,
    color: "#6b6d78",
    marginBottom: 12,
  },
  input: {
    background: "#f7f7f9",
    color: "#1a1b23",
    border: "1px solid #e7e7ec",
    borderRadius: 10,
    padding: "9px 11px",
    fontSize: 14,
    width: "100%",
    fontFamily: "inherit",
  },
  button: {
    background: "linear-gradient(135deg, #363a52, #545a7d)",
    color: "#fff",
    border: "none",
    borderRadius: 10,
    padding: "10px 16px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  result: {
    marginTop: 14,
    fontSize: 13,
    color: "#1a1b23",
    background: "#f0f0f4",
    border: "1px solid #e0e0e8",
    borderRadius: 10,
    padding: "9px 12px",
  },
};
