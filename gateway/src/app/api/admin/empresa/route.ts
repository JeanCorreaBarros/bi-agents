import { NextRequest, NextResponse } from "next/server";
import { requiereOwner, sesionActual } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Datos de la empresa de la sesión (Configuración → Empresa). */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });

  const s = await prisma.adminSettings.upsert({
    where: { id: sesion.empresaId },
    update: {},
    create: { id: sesion.empresaId },
    select: {
      empresaNombre: true,
      empresaNit: true,
      empresaEmail: true,
      empresaTelefono: true,
      empresaDireccion: true,
      empresaWeb: true,
    },
  });
  const empresa = await prisma.empresa.findUnique({
    where: { id: sesion.empresaId },
    select: { nombre: true },
  });
  return NextResponse.json({
    nombre: s.empresaNombre ?? empresa?.nombre ?? "",
    nit: s.empresaNit ?? "",
    email: s.empresaEmail ?? "",
    telefono: s.empresaTelefono ?? "",
    direccion: s.empresaDireccion ?? "",
    web: s.empresaWeb ?? "",
  });
}

export async function PATCH(req: NextRequest) {
  const sesion = await requiereOwner(req);
  if (!sesion) {
    return new NextResponse(
      "Solo un propietario puede cambiar los datos de la empresa",
      { status: 403 },
    );
  }

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const texto = (v: unknown) =>
    typeof v === "string" ? v.trim() || null : undefined;

  await prisma.adminSettings.upsert({
    where: { id: sesion.empresaId },
    create: { id: sesion.empresaId },
    update: {
      ...(texto(b.nombre) !== undefined && { empresaNombre: texto(b.nombre) }),
      ...(texto(b.nit) !== undefined && { empresaNit: texto(b.nit) }),
      ...(texto(b.email) !== undefined && { empresaEmail: texto(b.email) }),
      ...(texto(b.telefono) !== undefined && {
        empresaTelefono: texto(b.telefono),
      }),
      ...(texto(b.direccion) !== undefined && {
        empresaDireccion: texto(b.direccion),
      }),
      ...(texto(b.web) !== undefined && { empresaWeb: texto(b.web) }),
    },
  });

  // El nombre también vive en la empresa, que es lo que lista /master.
  const nombre = texto(b.nombre);
  if (nombre) {
    await prisma.empresa.update({ where: { id: sesion.empresaId }, data: { nombre } });
  }

  return NextResponse.json({ ok: true });
}
