import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/devgate";

/**
 * Se decide en CADA petición, no al construir la imagen.
 *
 * Sin esto, Next prerenderiza esta ruta durante `next build` — momento en el
 * que ENABLE_DEV_PAGES todavía no existe — y hornea el 404 en una página
 * estática. Cambiar la variable en el servidor después no serviría de nada,
 * porque ya no se vuelve a ejecutar este código.
 */
export const dynamic = "force-dynamic";

/** La página de demo solo existe en desarrollo. */
export default function DemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!devPagesEnabled()) notFound();
  return <>{children}</>;
}
