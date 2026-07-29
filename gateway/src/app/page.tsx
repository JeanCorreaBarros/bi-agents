import { redirect } from "next/navigation";

/**
 * Página raíz.
 *
 * El gateway es un servicio, no un sitio público: lo único que tiene sentido
 * enseñar en su dirección es la puerta del panel. Antes mostraba el chat de
 * prueba en desarrollo, y eso hacía que abrir la dirección del servicio
 * pareciera una web de chat abierta a cualquiera.
 *
 * El chat de prueba sigue en `/demo` mientras las páginas de desarrollo estén
 * activas (`ENABLE_DEV_PAGES`).
 */
export const dynamic = "force-dynamic";

export default function Home() {
  redirect("/admin");
}
