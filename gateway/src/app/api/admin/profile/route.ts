import { NextRequest, NextResponse } from "next/server";
import {
  getProfile,
  hashPassword,
  verifyPassword,
  cookieDeSesion,
  sesionActual,
  ADMIN_COOKIE,
} from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { EMPRESA_PRINCIPAL } from "@/lib/empresas";

export const runtime = "nodejs";

/** GET: datos de quien está en sesión (nunca la contraseña). */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  return NextResponse.json(await getProfile(sesion));
}

/**
 * PATCH: actualiza nombre/correo, ajustes del panel y, opcionalmente, la
 * contraseña.
 *
 * Para cambiar la contraseña hay que enviar también la actual, aunque ya se
 * tenga sesión — así una sesión olvidada abierta no basta para secuestrar la
 * cuenta.
 */
export async function PATCH(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  /** Ajustes del panel: son del gateway, no de la persona. */
  const ajustes: Record<string, unknown> = {};
  /** Datos de la persona: van a su usuario, o a los ajustes si es el legado. */
  const perfil: Record<string, unknown> = {};

  if (typeof b.name === "string" && b.name.trim()) perfil.name = b.name.trim();
  if (typeof b.email === "string") perfil.email = b.email.trim() || null;

  // Orden de las tarjetas: llega como lista de identificadores.
  if (Array.isArray(b.panelOrder)) {
    ajustes.panelOrder = b.panelOrder
      .filter((x: unknown) => typeof x === "string")
      .join(",");
  }
  // Dirección pública del gateway (links de descarga). Vacío = se deduce sola.
  // Es de toda la plataforma: solo el propietario de la empresa principal.
  if (typeof b.publicUrl === "string") {
    if (sesion.empresaId !== EMPRESA_PRINCIPAL || sesion.role !== "owner") {
      return new NextResponse("No puedes cambiar la dirección pública", { status: 403 });
    }
    const url = b.publicUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      return new NextResponse(
        "La dirección debe empezar por http:// o https://",
        { status: 400 },
      );
    }
    ajustes.publicUrl = url.replace(/\/+$/, "") || null;
  }

  let passwordCambiada = false;

  if (typeof b.newPassword === "string" && b.newPassword) {
    if (b.newPassword.length < 8) {
      return new NextResponse("La contraseña debe tener al menos 8 caracteres", {
        status: 400,
      });
    }
    if (!(await verifyPassword(String(b.currentPassword ?? ""), sesion))) {
      return new NextResponse("La contraseña actual no es correcta", {
        status: 401,
      });
    }
    perfil.passwordHash = hashPassword(b.newPassword);
    passwordCambiada = true;
  }

  if (Object.keys(ajustes).length === 0 && Object.keys(perfil).length === 0) {
    return new NextResponse("Nada que actualizar", { status: 400 });
  }

  // Con usuarios creados, lo de la persona va a SU fila; sin ellos, sigue en
  // los ajustes como antes (modo heredado).
  if (Object.keys(perfil).length > 0) {
    if (sesion.legado) {
      Object.assign(ajustes, perfil);
    } else {
      await prisma.adminUser.update({ where: { id: sesion.id }, data: perfil });
    }
  }

  if (Object.keys(ajustes).length > 0) {
    await prisma.adminSettings.upsert({
      where: { id: sesion.empresaId },
      update: ajustes,
      create: { id: sesion.empresaId, ...ajustes },
    });
  }

  const res = NextResponse.json({ ok: true, passwordCambiada });

  // Al cambiar la contraseña cambia la firma de la sesión: se renueva la
  // cookie para no echar de la sesión a quien acaba de hacerlo.
  if (passwordCambiada) {
    res.cookies.set(ADMIN_COOKIE, await cookieDeSesion(sesion), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
  }

  return res;
}
