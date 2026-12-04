import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { crearEmpresa, validarAltaEmpresa } from "@/lib/empresas";

export const runtime = "nodejs";

/**
 * Alta de una empresa nueva (tenant) desde /master.
 *
 * Es la única forma de crear empresas: el registro público está cerrado y en
 * la web se ofrece "Solicitar una demo". Se crea la empresa, sus ajustes, su
 * suscripción (prueba o el plan elegido) y su propietario, que luego entra
 * con su usuario y contraseña e invita al resto desde Configuración → Usuarios.
 */
export async function POST(req: NextRequest) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const r = validarAltaEmpresa(b);
  if ("error" in r) return new NextResponse(r.error, { status: 400 });

  // El usuario es único en toda la plataforma: con él se sabe a qué empresa entra.
  if (await prisma.adminUser.findUnique({ where: { username: r.data.username } })) {
    return new NextResponse("Ese usuario ya está en uso. Elige otro.", { status: 409 });
  }

  const planId = typeof b.planId === "string" && b.planId ? b.planId : null;
  try {
    const { empresa, owner } = await crearEmpresa({ ...r.data, planId });
    return NextResponse.json({ id: empresa.id, nombre: empresa.nombre, usuario: owner.username });
  } catch (e) {
    return new NextResponse((e as Error).message || "No se pudo crear la empresa", { status: 400 });
  }
}
