import { NextRequest, NextResponse } from "next/server";
import {
  isAuthed,
  getProfile,
  hashPassword,
  verifyPassword,
  sessionToken,
  ADMIN_COOKIE,
} from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** GET: datos del administrador (nunca la contraseña). */
export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) {
    return new NextResponse("No autorizado", { status: 401 });
  }
  return NextResponse.json(await getProfile());
}

/**
 * PATCH: actualiza nombre/correo y, opcionalmente, la contraseña.
 *
 * Para cambiar la contraseña hay que enviar también la actual, aunque ya se
 * tenga sesión — así una sesión olvidada abierta no basta para secuestrar la
 * cuenta.
 */
export async function PATCH(req: NextRequest) {
  if (!(await isAuthed(req))) {
    return new NextResponse("No autorizado", { status: 401 });
  }

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const data: Record<string, unknown> = {};
  if (typeof b.name === "string" && b.name.trim()) data.name = b.name.trim();
  if (typeof b.email === "string") data.email = b.email.trim() || null;
  // Orden de las tarjetas: llega como lista de identificadores.
  if (Array.isArray(b.panelOrder)) {
    data.panelOrder = b.panelOrder
      .filter((x: unknown) => typeof x === "string")
      .join(",");
  }

  let passwordCambiada = false;

  if (typeof b.newPassword === "string" && b.newPassword) {
    if (b.newPassword.length < 8) {
      return new NextResponse("La contraseña debe tener al menos 8 caracteres", {
        status: 400,
      });
    }
    if (!(await verifyPassword(String(b.currentPassword ?? "")))) {
      return new NextResponse("La contraseña actual no es correcta", {
        status: 401,
      });
    }
    data.passwordHash = hashPassword(b.newPassword);
    passwordCambiada = true;
  }

  if (Object.keys(data).length === 0) {
    return new NextResponse("Nada que actualizar", { status: 400 });
  }

  await prisma.adminSettings.upsert({
    where: { id: "singleton" },
    update: data,
    create: { id: "singleton", ...data },
  });

  const res = NextResponse.json({ ok: true, passwordCambiada });

  // Al cambiar la contraseña cambia el token de sesión: se renueva la cookie
  // para no echar de la sesión a quien acaba de hacerlo.
  if (passwordCambiada) {
    res.cookies.set(ADMIN_COOKIE, await sessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
  }

  return res;
}
