import { NextRequest, NextResponse } from "next/server";
import { esMaster } from "@/lib/master-auth";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/admin-auth";
import { claveAleatoria } from "@/lib/empresa-demo";
import { EMAIL_RE, ROLES_VALIDOS, USUARIO_RE, validarClave } from "@/lib/master-usuarios";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Añade un usuario a una empresa desde /master. Sin contraseña, se genera una
 * y se devuelve una sola vez.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!esMaster(req)) return new NextResponse("No autorizado", { status: 401 });
  const { id } = await params;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  if (!(await prisma.empresa.findUnique({ where: { id }, select: { id: true } }))) {
    return new NextResponse("Empresa no encontrada", { status: 404 });
  }

  const name = String(b.name ?? "").trim();
  const username = String(b.username ?? "").trim().toLowerCase();
  const email = String(b.email ?? "").trim();
  const role = String(b.role ?? "admin");
  const clave = String(b.password ?? "") || claveAleatoria();

  if (!name || name.length > 80) return new NextResponse("Escribe el nombre", { status: 400 });
  if (!USUARIO_RE.test(username)) {
    return new NextResponse("El usuario debe tener entre 3 y 32 caracteres: letras, números, punto, guion o guion bajo", { status: 400 });
  }
  if (email && !EMAIL_RE.test(email)) return new NextResponse("El correo no es válido", { status: 400 });
  if (!(ROLES_VALIDOS as readonly string[]).includes(role)) return new NextResponse("Rol inválido", { status: 400 });
  const malClave = validarClave(clave);
  if (malClave) return new NextResponse(malClave, { status: 400 });

  // El usuario es único en toda la plataforma: con él se sabe a qué empresa entra.
  if (await prisma.adminUser.findUnique({ where: { username } })) {
    return new NextResponse("Ese usuario ya está en uso. Elige otro.", { status: 409 });
  }

  const u = await prisma.adminUser.create({
    data: { name, username, email: email || null, role, active: true, passwordHash: hashPassword(clave), empresaId: id },
    select: { id: true, username: true },
  });
  return NextResponse.json(
    { id: u.id, usuario: u.username, clave: b.password ? null : clave },
    { headers: { "Cache-Control": "no-store" } },
  );
}
