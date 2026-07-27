"use client";

import { useEffect, useRef, useState } from "react";

type Role = "user" | "assistant";
type Message = { role: Role; content: string };
type AppInfo = {
  slug: string;
  name: string;
  provider: string;
  model: string;
  hasKey: boolean;
  showUsage: boolean;
};

export default function DevChat() {
  const [apps, setApps] = useState<AppInfo[]>([]);
  const [appId, setAppId] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [usageTotal, setUsageTotal] = useState<number | null>(null);
  const [lastDelta, setLastDelta] = useState<number | null>(null);
  const baselineRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/apps")
      .then((r) => r.json())
      .then((d: { apps: AppInfo[] }) => {
        setApps(d.apps);
        if (d.apps[0]) setAppId(d.apps[0].slug);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const current = apps.find((a) => a.slug === appId);

  async function refreshUsage(computeDelta: boolean, slug: string) {
    try {
      const r = await fetch(`/api/usage?slug=${slug}`);
      const d = await r.json();
      if (!d.enabled) return;
      if (computeDelta && baselineRef.current != null) {
        setLastDelta(d.totalTokens - baselineRef.current);
      }
      baselineRef.current = d.totalTokens;
      setUsageTotal(d.totalTokens);
    } catch {
      /* contador best-effort */
    }
  }

  // Al cambiar de app, reinicia el contador y toma la línea base.
  useEffect(() => {
    setUsageTotal(null);
    setLastDelta(null);
    baselineRef.current = null;
    const app = apps.find((a) => a.slug === appId);
    if (app?.showUsage) refreshUsage(false, app.slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId, apps]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy || !current) return;

    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "assistant", content: "" }]);

    try {
      // Se llama al proxy interno por slug: el navegador nunca ve el appToken
      // (mismo patrón que usaría una app real con su propio proxy).
      const res = await fetch(`/api/agent-demo?slug=${current.slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => "Error");
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = {
            role: "assistant",
            content: `⚠️ ${res.status}: ${errText}`,
          };
          return copy;
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: "assistant", content: acc };
          return copy;
        });
      }
    } catch (err) {
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = {
          role: "assistant",
          content: `⚠️ Error de red: ${String(err)}`,
        };
        return copy;
      });
    } finally {
      setBusy(false);
      if (current?.showUsage) {
        const slug = current.slug;
        setTimeout(() => refreshUsage(true, slug), 600);
      }
    }
  }

  return (
    <div className="wrap">
      <h1>Agente IA — Gateway (F1)</h1>
      <p className="sub">
        Apps en base de datos, key por app cifrada, auth por appToken. Cambia el
        selector para ver OpenAI vs Claude.
      </p>

      <div className="controls">
        <select
          value={appId}
          onChange={(e) => {
            setAppId(e.target.value);
            setMessages([]);
          }}
        >
          {apps.map((a) => (
            <option key={a.slug} value={a.slug}>
              {a.name}
            </option>
          ))}
        </select>
        {current && (
          <span className="badge">
            {current.provider} · {current.model}
          </span>
        )}
        {current && !current.hasKey && (
          <span className="badge warn">sin key</span>
        )}
      </div>

      {current?.showUsage && usageTotal !== null && (
        <div className="usage-bar">
          <span>
            Tokens · total app: <b>{usageTotal.toLocaleString()}</b>
          </span>
          {lastDelta !== null && (
            <span className="delta">+{lastDelta.toLocaleString()} último</span>
          )}
        </div>
      )}

      <div className="messages">
        {messages.length === 0 && (
          <div className="empty">
            {current && !current.hasKey
              ? `Esta app aún no tiene key. Ponla con: npm run set-key -- ${current.slug} ${current.provider} <key>`
              : "Escribe un mensaje para empezar."}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <div className="role">{m.role}</div>
            {m.content || "…"}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={send}>
        <div className="formInner">
          <input
            type="text"
            placeholder="Escribe tu mensaje…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
          />
          <button type="submit" disabled={busy || !input.trim()}>
            {busy ? "…" : "Enviar"}
          </button>
        </div>
      </form>
    </div>
  );
}
