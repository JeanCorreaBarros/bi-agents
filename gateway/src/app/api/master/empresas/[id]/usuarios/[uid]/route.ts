import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/admin-auth";
import { claveAleatoria } from "@/lib/empresa-demo";
import { EMAIL_RE, ROLES_VALIDOS, USUARIO_RE, seQuedaSinPropietario, validarClave } from "@/lib/master-usuarios";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string; uid: string }> };

async function delaEmpresa(id: string, uid: string) {
  return prisma.adminUser.findFirst({ where: { id: uid, empresaId: id } });
}

/**
 * Edita un usuario de la empresa: nombre, usuario, correo, rol, activo y
 * contraseña. `clave: "generar"` pone una aleatoria y la devuelve una sola
 * vez; cambiarla cierra sus sesiones abiertas (la firma depende del hash).
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id, uid } = await params;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const u = await delaEmpresa(id, uid);
  if (!u) return new NextResponse("Usuario no encontrado en esta empresa", { status: 404 });

  const data: { name?: string; username?: string; email?: string | null; role?: string; active?: boolean; passwordHash?: string } = {};

  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (!name || name.length > 80) return new NextResponse("Escribe el nombre", { status: 400 });
    data.name = name;
  }
  if (b.username !== undefined) {
    const username = String(b.username).trim().toLowerCase();
    if (!USUARIO_RE.test(username)) {
      return new NextResponse("El usuario debe tener entre 3 y 32 caracteres: letras, números, punto, guion o guion bajo", { status: 400 });
    }
    if (username !== u.username && (await prisma.adminUser.findUnique({ where: { username } }))) {
      return new NextResponse("Ese usuario ya está en uso. Elige otro.", { status: 409 });
    }
    data.username = username;
  }
  if (b.email !== undefined) {
    const email = String(b.email ?? "").trim();
    if (email && !EMAIL_RE.test(email)) return new NextResponse("El correo no es válido", { status: 400 });
    data.email = email || null;
  }
  if (b.role !== undefined) {
    const role = String(b.role);
    if (!(ROLES_VALIDOS as readonly string[]).includes(role)) return new NextResponse("Rol inválido", { status: 400 });
    data.role = role;
  }
  if (b.active !== undefined) data.active = Boolean(b.active);

  // La empresa no puede quedarse sin nadie que la administre.
  const dejaDeSerOwner = u.role === "owner" && u.active && ((data.role !== undefined && data.role !== "owner") || data.active === false);
  if (dejaDeSerOwner && (await seQuedaSinPropietario(id, uid))) {
    return new NextResponse("Es el único propietario activo de la empresa. Nombra otro propietario antes.", { status: 400 });
  }

  let clave: string | null = null;
  if (b.clave !== undefined) {
    clave = b.clave === "generar" ? claveAleatoria() : String(b.clave);
    const mal = validarClave(clave);
    if (mal) return new NextResponse(mal, { status: 400 });
    data.passwordHash = hashPassword(clave);
  }

  await prisma.adminUser.update({ where: { id: uid }, data });
  return NextResponse.json(
    { ok: true, clave: b.clave === "generar" ? clave : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Borra un usuario. Sus agentes quedan sin dueño, no se borran. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id, uid } = await params;
  const u = await delaEmpresa(id, uid);
  if (!u) return new NextResponse("Usuario no encontrado en esta empresa", { status: 404 });
  if (u.role === "owner" && u.active && (await seQuedaSinPropietario(id, uid))) {
    return new NextResponse("Es el único propietario activo de la empresa. Nombra otro propietario antes.", { status: 400 });
  }
  await prisma.adminUser.delete({ where: { id: uid } });
  return NextResponse.json({ ok: true });
}
