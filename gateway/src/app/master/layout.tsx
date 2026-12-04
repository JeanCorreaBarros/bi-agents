import "./master.css";

export const metadata = {
  title: "Master — Bi-Agents",
  // Panel interno: que ningún buscador lo indexe.
  robots: { index: false, follow: false },
};

export default function MasterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
