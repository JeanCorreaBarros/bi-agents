import { NextRequest, NextResponse } from "next/server";
import { getAppByToken } from "@/lib/apps";
import { leerSpecDesdeUrl } from "@/lib/openapi";
import { guardarEndpointsImportados } from "@/lib/api-import";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Sincroniza las herramientas de un agente con su propio Swagger/OpenAPI,
 * server-to-server, sin entrar al panel — para que una app pueda llamarlo
 * después de cada despliegue suyo y mantener al agente al día con sus
 * endpoints reales.
 *
 *   POST /api/apps/sync-openapi
 *   Cabecera: x-app-token: app_...
 *   Body:     { "specUrl": "https://tu-dominio.com/api/openapi" }
 *
 * Se autentica con el `appToken` del agente — el mismo que ya usa tu proxy
 * para el chat — y NO con las claves `agk_` de consumidor de la API
 * (Configuración → un agente → API para otras apps): esas son para HABLAR
 * con el agente, no para reconfigurarlo. Mezclar los dos dejaría que
 * cualquier integración de chat de un cliente tuyo pudiera reescribir las
 * herramientas del agente, que es un salto de privilegio que no toca.
 *
 * A diferencia del importador del panel, aquí no hay nadie marcando
 * casillas: se aplica la misma regla por defecto que el asistente del panel
 * sugiere al leer un Swagger por primera vez — los endpoints que YA estaban
 * en este grupo se conservan tal como estaban (activados o no), y de los
 * NUEVOS solo se activan los GET. Si quieres más control que eso, usa el
 * panel.
 *
 * El nombre del grupo sale del dominio de `specUrl`, así que llamar a este
 * endpoint varias veces con la misma URL siempre actualiza el MISMO grupo,
 * en vez de crear uno nuevo cada vez.
 */
export async function POST(req: NextRequest) {
  const app = await getAppByToken(req.headers.get("x-app-token") ?? "");
  if (!app) {
    return new NextResponse("Token de agente inválido o agente desactivado", {
      status: 401,
    });
  }

  const b = await req.json().catch(() => null);
  const specUrl = String(b?.specUrl ?? "").trim();
  if (!specUrl) return new NextResponse("Falta 'specUrl'", { status: 400 });
  if (!/^https?:\/\//i.test(specUrl)) {
    return new NextResponse("specUrl debe empezar por http:// o https://", { status: 400 });
  }

  let leido: Awaited<ReturnType<typeof leerSpecDesdeUrl>>;
  try {
    leido = await leerSpecDesdeUrl(specUrl);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error desconocido";
    return new NextResponse(`No se pudo leer el Swagger: ${msg}`, { status: 400 });
  }
  if (leido.endpoints.length === 0) {
    return new NextResponse("No se encontró ningún endpoint en ese documento.", {
      status: 400,
    });
  }

  // El nombre del grupo se deriva de la URL, para que la llamada sea
  // idempotente: la misma specUrl siempre cae en el mismo grupo.
  let nombreGrupo: string;
  try {
    nombreGrupo = new URL(specUrl).hostname;
  } catch {
    nombreGrupo = "api";
  }

  const grupoExistente = await prisma.apiImportada.findUnique({
    where: { appId_name: { appId: app.id, name: nombreGrupo } },
    include: { tools: { select: { name: true } } },
  });

  // Se puede pedir explícitamente el candado; si no, se conserva el que ya
  // tenía el grupo, y uno NUEVO nace con él puesto — igual que en el panel.
  const soloLectura =
    typeof b?.soloLectura === "boolean" ? b.soloLectura : (grupoExistente?.soloLectura ?? true);

  const grupo = await prisma.apiImportada.upsert({
    where: { appId_name: { appId: app.id, name: nombreGrupo } },
    create: {
      appId: app.id,
      name: nombreGrupo,
      baseUrl: leido.baseUrlSugerida,
      specUrl,
      soloLectura,
      // La autenticación de esta API (si hace falta) se pone desde el panel,
      // no aquí: este endpoint sincroniza la FORMA de los endpoints, no
      // gestiona secretos.
    },
    update: {
      baseUrl: leido.baseUrlSugerida,
      specUrl,
      soloLectura,
    },
  });

  const yaEstaban = new Set((grupoExistente?.tools ?? []).map((t) => t.name));
  const seleccionados = leido.endpoints.map((e) => ({
    ...e,
    enabled: yaEstaban.has(e.name) || e.method === "GET",
  }));

  const { creados, actualizados, omitidosPorNombre } = await guardarEndpointsImportados(
    app.id,
    grupo.id,
    leido.baseUrlSugerida,
    seleccionados,
  );

  return NextResponse.json({
    ok: true,
    grupo: nombreGrupo,
    baseUrl: leido.baseUrlSugerida,
    endpointsEncontrados: leido.endpoints.length,
    creados,
    actualizados,
    omitidosPorNombre,
    omitidosPorFormato: leido.omitidos,
  });
}
