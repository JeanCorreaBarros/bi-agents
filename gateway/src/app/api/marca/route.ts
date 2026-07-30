import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Nombre de la empresa, para la marca del panel.
 *
 * Es PÚBLICO a propósito: la pantalla de acceso tiene que enseñarlo antes de
 * que nadie inicie sesión, y una ruta con sesión no sirve para eso.
 *
 * Por eso devuelve ÚNICAMENTE el nombre. El NIT, el correo, el teléfono y la
 * dirección se quedan en `/api/admin/empresa`, detrás de la sesión: son datos
 * de la empresa, no un logotipo.
 */
export async function GET() {
  const s = await prisma.adminSettings
    .findUnique({
      where: { id: "singleton" },
      select: { empresaNombre: true },
    })
    .catch(() => null);

  return NextResponse.json({ empresa: s?.empresaNombre?.trim() || "" });
}
