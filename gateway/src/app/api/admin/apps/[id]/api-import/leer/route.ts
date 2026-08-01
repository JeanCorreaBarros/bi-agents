import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { leerSpecDesdeUrl } from "@/lib/openapi";

export const runtime = "nodejs";

/**
 * Vista previa: lee un Swagger/OpenAPI y devuelve la lista de endpoints que
 * encontró, SIN guardar nada. El administrador elige cuáles quiere y recién
 * entonces se llama a `POST /api-import` con los que marcó.
 *
 * Es de escritura (no de solo lectura) aunque no toque la base de datos: el
 * propio servidor hace una petición de red a una URL que escribe el
 * administrador, y eso hay que tratarlo con la misma cautela que cualquier
 * otra acción que cambia algo — un `viewer` no debería poder usar el gateway
 * como intermediario para tantear direcciones internas.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const b = await req.json().catch(() => null);
  const specUrl = String(b?.specUrl ?? "").trim();
  if (!specUrl) return new NextResponse("Falta la URL del Swagger", { status: 400 });
  if (!/^https?:\/\//i.test(specUrl)) {
    return new NextResponse("La URL debe empezar por http:// o https://", { status: 400 });
  }

  try {
    const leido = await leerSpecDesdeUrl(specUrl);
    if (leido.endpoints.length === 0) {
      return new NextResponse(
        "No se encontró ningún endpoint en ese documento.",
        { status: 400 },
      );
    }
    return NextResponse.json(leido);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error desconocido";
    return new NextResponse(`No se pudo leer el Swagger: ${msg}`, { status: 400 });
  }
}
