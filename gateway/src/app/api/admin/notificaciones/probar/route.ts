import { NextRequest, NextResponse } from "next/server";
import { requiereOwner } from "@/lib/admin-auth";
import { enviarAlWebhook } from "@/lib/notificaciones";

export const runtime = "nodejs";

/**
 * Manda un aviso de prueba al webhook y cuenta qué contestó.
 *
 * Sin esto, la única forma de saber si la URL está bien era esperar a que
 * pasara algo de verdad — y si no llegaba, no había manera de distinguir
 * entre "no ha pasado nada" y "está mal configurado".
 *
 * Solo el propietario: el que puede cambiar la URL es el que puede probarla.
 */
export async function POST(req: NextRequest) {
  const sesion = await requiereOwner(req);
  if (!sesion) {
    return new NextResponse(
      "Solo un propietario puede probar el webhook",
      { status: 403 },
    );
  }

  const r = await enviarAlWebhook(sesion.empresaId, {
    evento: "prueba",
    mensaje: `Prueba enviada desde el panel por ${sesion.name}.`,
  });

  return NextResponse.json(r);
}
