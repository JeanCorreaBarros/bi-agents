import { bloqueoDePlan } from "@/lib/funciones-plan";
import { NextRequest, NextResponse } from "next/server";
import {
  hashPassword,
  requiereOwner,
  sesionActual,
} from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const ROLES = ["owner", "admin", "viewer"];

/** Lista de usuarios. Nunca sale ningún hash. */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  // Solo los de SU empresa: nunca se listan personas de otras empresas.
  const usuarios = await prisma.adminUser.findMany({
    where: { empresaId: sesion.empresaId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      username: true,
      name: true,
      email: true,
      role: true,
      active: true,
      lastLogin: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ usuarios, yo: sesion.id });
}

/**
 * Crear usuario. Propietarios y administradores.
 *
 * Un administrador puede crear cuentas de cualquier rol, propietario incluido.
 * Es una decisión consciente del producto: implica que un administrador puede
 * darse control total creándose una cuenta propietaria, así que el rol
 * «administrador» hay que darlo con la misma confianza que el de propietario.
 */
export async function POST(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion || (sesion.role !== "owner" && sesion.role !== "admin")) {
    return new NextResponse(
      "Necesitas rol «propietario» o «administrador» para crear usuarios",
      { status: 403 },
    );
  }

  const sinPlan = await bloqueoDePlan(sesion.empresaId, "usuarios");
  if (sinPlan) return new NextResponse(sinPlan, { status: 402 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const username = String(b.username ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").trim();
  const password = String(b.password ?? "");
  const role = String(b.role ?? "admin");

  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return new NextResponse(
      "El usuario debe tener entre 3 y 32 caracteres: letras, números, punto, guión o guión bajo",
      { status: 400 },
    );
  }
  if (!name) return new NextResponse("Falta el nombre", { status: 400 });
  if (password.length < 8) {
    return new NextResponse("La contraseña debe tener al menos 8 caracteres", {
      status: 400,
    });
  }
  if (!ROLES.includes(role)) {
    return new NextResponse("Rol inválido", { status: 400 });
  }

  const existe = await prisma.adminUser.findUnique({ where: { username } });
  if (existe) {
    // El usuario es único en toda la plataforma (se entra solo con él).
    return new NextResponse("Ese nombre de usuario ya está en uso", { status: 409 });
  }

  const creado = await prisma.adminUser.create({
    data: {
      username,
      name,
      email: String(b.email ?? "").trim() || null,
      passwordHash: hashPassword(password),
      role,
      empresaId: sesion.empresaId,
    },
    select: { id: true, username: true },
  });

  return NextResponse.json(creado);
}

/** Cambiar nombre, rol, estado o contraseña de un usuario. */
export async function PATCH(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });

  const b = await req.json().catch(() => null);
  if (!b?.id) return new NextResponse("Falta el id", { status: 400 });

  const propio = sesion.id === b.id;
  // Cada quien puede cambiar lo suyo; el resto, solo quien manda.
  if (!propio && sesion.role !== "owner") {
    return new NextResponse("No puedes modificar a otros usuarios", {
      status: 403,
    });
  }

  const data: Record<string, unknown> = {};
  if (typeof b.name === "string" && b.name.trim()) data.name = b.name.trim();
  if (typeof b.email === "string") data.email = b.email.trim() || null;
  if (typeof b.password === "string" && b.password) {
    if (b.password.length < 8) {
      return new NextResponse("La contraseña debe tener al menos 8 caracteres", {
        status: 400,
      });
    }
    data.passwordHash = hashPassword(b.password);
  }

  // Rol y estado solo los toca quien manda, y nunca sobre sí mismo: si el
  // único propietario se degrada o se apaga, nadie puede volver a entrar a
  // arreglarlo.
  if (typeof b.role === "string" || typeof b.active === "boolean") {
    if (sesion.role !== "owner") {
      return new NextResponse("Solo un propietario cambia roles o estados", {
        status: 403,
      });
    }
    if (propio) {
      return new NextResponse(
        "No puedes cambiar tu propio rol ni desactivarte: pídeselo a otro propietario",
        { status: 400 },
      );
    }
    if (typeof b.role === "string") {
      if (!ROLES.includes(b.role)) {
        return new NextResponse("Rol inválido", { status: 400 });
      }
      data.role = b.role;
    }
    if (typeof b.active === "boolean") data.active = b.active;
  }

  // Solo dentro de la empresa: un id de otra empresa se trata como inexistente.
  const { count } = await prisma.adminUser.updateMany({
    where: { id: b.id, empresaId: sesion.empresaId },
    data,
  });
  if (count === 0) return new NextResponse("Usuario no encontrado", { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Borrar usuario. Solo quien manda, y nunca al último propietario. */
export async function DELETE(req: NextRequest) {
  const sesion = await requiereOwner(req);
  if (!sesion) {
    return new NextResponse("Solo un propietario puede borrar usuarios", {
      status: 403,
    });
  }

  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) return new NextResponse("Falta el id", { status: 400 });
  if (id === sesion.id) {
    return new NextResponse("No puedes borrar tu propio usuario", {
      status: 400,
    });
  }

  const objetivo = await prisma.adminUser.findFirst({
    where: { id, empresaId: sesion.empresaId },
  });
  if (!objetivo) return NextResponse.json({ ok: true });

  if (objetivo.role === "owner") {
    const propietarios = await prisma.adminUser.count({
      where: { role: "owner", active: true, empresaId: sesion.empresaId },
    });
    if (propietarios <= 1) {
      return new NextResponse(
        "Es el único propietario: si lo borras nadie podría gestionar el panel",
        { status: 400 },
      );
    }
  }

  await prisma.adminUser.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
