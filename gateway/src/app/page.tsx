import Link from "next/link";
import { devPagesEnabled } from "@/lib/devgate";
import DevChat from "./DevChat";

/**
 * Página raíz.
 *
 * En desarrollo muestra el chat de prueba. En producción no se expone: el
 * gateway es un servicio, no un sitio público — solo queda el enlace al panel.
 *
 * Dinámica por lo mismo que /demo: si se prerenderiza, la decisión se toma al
 * construir la imagen y la variable del servidor deja de tener efecto.
 */
export const dynamic = "force-dynamic";

export default function Home() {
  if (devPagesEnabled()) return <DevChat />;

  return (
    <div className="wrap" style={{ textAlign: "center", paddingTop: 80 }}>
      <h1>Agente IA — Gateway</h1>
      <p className="sub">Servicio en funcionamiento.</p>
      <Link href="/admin" className="badge" style={{ textDecoration: "none" }}>
        Ir al panel de administración
      </Link>
    </div>
  );
}
