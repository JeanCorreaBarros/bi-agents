import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agente IA — Gateway (F0)",
  description: "Prueba del gateway agnóstico OpenAI/Claude",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
