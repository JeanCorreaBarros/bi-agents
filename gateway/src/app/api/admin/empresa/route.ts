import { NextRequest, NextResponse } from "next/server";
import { isAuthed, requiereOwner } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Datos de la empresa (Configuración → Empresa). */
export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) {
    return new NextResponse("No autorizado", { status: 401 });
  }
  const s = await prisma.adminSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
    select: {
      empresaNombre: true,
      empresaNit: true,
      empresaEmail: true,
      empresaTelefono: true,
      empresaDireccion: true,
      empresaWeb: true,
    },
  });
  return NextResponse.json({
    nombre: s.empresaNombre ?? "",
    nit: s.empresaNit ?? "",
    email: s.empresaEmail ?? "",
    telefono: s.empresaTelefono ?? "",
    direccion: s.empresaDireccion ?? "",
    web: s.empresaWeb ?? "",
  });
}

export async function PATCH(req: NextRequest) {
  if (!(await requiereOwner(req))) {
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
    where: { id: "singleton" },
    create: { id: "singleton" },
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

  return NextResponse.json({ ok: true });
}
