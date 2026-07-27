import { getAppBySlug } from "@/lib/apps";
import { usageTotals } from "@/lib/usage";

// Totales de tokens de una app (para el contador de la página de dev).
// Solo responde datos si la app tiene el contador activado.
export const runtime = "nodejs";

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  const app = await getAppBySlug(slug);
  if (!app) return new Response("App no encontrada", { status: 404 });

  if (!app.showUsage) {
    return Response.json({ enabled: false });
  }

  const totals = await usageTotals(app.id);
  return Response.json({ enabled: true, ...totals });
}
