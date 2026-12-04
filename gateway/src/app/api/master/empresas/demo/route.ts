import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prepararEmpresaDemo } from "@/lib/empresa-demo";

export const runtime = "nodejs";

/**
 * Crea (o restablece) la empresa de demostración desde /master.
 *
 * Devuelve la contraseña nueva UNA sola vez, para que el superadministrador
 * la copie; no se guarda en claro en ningún sitio.
 */
export async function POST(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  try {
    const r = await prepararEmpresaDemo();
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return new NextResponse((e as Error).message || "No se pudo preparar la empresa demo", { status: 400 });
  }
}
