import { AgentOrb } from "../../../../widget/AgentChat";
import { PieDePagina } from "../PieDePagina";
import { AvisoCookies } from "../Cookies";
import "./legal.css";

export const metadata = {
  title: "Legal — Bi-Agents",
};

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg">
      <header className="lg-top">
        <div className="lg-top-in">
          <a href="/admin" className="lg-logo">
            <AgentOrb size={24} accent="#8b5cf6" mood="idle" />
            <span>
              Bi-<strong>Agents</strong>
            </span>
          </a>
          <a href="/admin" className="lg-volver">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Volver al inicio
          </a>
        </div>
      </header>
      {children}
      <PieDePagina />
      <AvisoCookies />
    </div>
  );
}
