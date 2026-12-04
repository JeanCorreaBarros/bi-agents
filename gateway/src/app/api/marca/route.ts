import { NextResponse, type NextRequest } from "next/server";
import { sesionActual } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Nombre de la empresa de quien está en sesión, para la marca del panel.
 *
 * Sin sesión devuelve vacío: con varias empresas en la plataforma no hay "una"
 * empresa que enseñar en la pantalla de acceso. Solo sale el nombre; el NIT,
 * el correo y demás siguen en `/api/admin/empresa`.
 */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req).catch(() => null);
  if (!sesion) return NextResponse.json({ empresa: "" });

  const s = await prisma.adminSettings
    .findUnique({ where: { id: sesion.empresaId }, select: { empresaNombre: true } })
    .catch(() => null);
  const e = s?.empresaNombre?.trim()
    ? null
    : await prisma.empresa.findUnique({ where: { id: sesion.empresaId }, select: { nombre: true } });

  return NextResponse.json({ empresa: s?.empresaNombre?.trim() || e?.nombre || "" });
}
