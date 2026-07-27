import { listAppsForDev } from "@/lib/apps";
import { devPagesEnabled, devDisabledResponse } from "@/lib/devgate";

/**
 * Lista de apps para las páginas de prueba locales (`/` y `/demo`).
 *
 * NO expone appTokens: solo datos de presentación. Aun así está limitado a
 * desarrollo, porque revela qué apps y modelos tienes configurados.
 */
export const runtime = "nodejs";

export async function GET() {
  if (!devPagesEnabled()) return devDisabledResponse();

  const apps = await listAppsForDev();
  return Response.json({ apps });
}
