import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Registro público ("Crear cuenta" en el acceso).
 *
 * Toda cuenta nueva nace desactivada y con rol «viewer» (solo mirar). Un
 * propietario la activa —y le sube el rol si hace falta— en
 * Configuración → Usuarios. Ni siquiera la primera cuenta se hace
 * propietaria sola: en una instalación recién montada, cualquiera que
 * abriera la página antes que el dueño se quedaría con el panel.
 */

/** Límite sencillo por IP para que el formulario no sirva para llenar la tabla. */
const VENTANA_MS = 10 * 60 * 1000;
const MAX_POR_VENTANA = 5;
const intentos = new Map<string, number[]>();

function demasiados(ip: string): boolean {
  const ahora = Date.now();
  const lista = (intentos.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  lista.push(ahora);
  intentos.set(ip, lista);
  return lista.length > MAX_POR_VENTANA;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (demasiados(ip)) {
    return new NextResponse("Demasiados intentos. Espera unos minutos.", { status: 429 });
  }

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const username = String(b.username ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").trim();
  const email = String(b.email ?? "").trim();
  const password = String(b.password ?? "");

  if (!name || name.length > 80) {
    return new NextResponse("Escribe tu nombre", { status: 400 });
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return new NextResponse(
      "El usuario debe tener entre 3 y 32 caracteres: letras, números, punto, guion o guion bajo",
      { status: 400 },
    );
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return new NextResponse("El correo no es válido", { status: 400 });
  }
  if (password.length < 8 || password.length > 200) {
    return new NextResponse("La contraseña debe tener al menos 8 caracteres", { status: 400 });
  }

  const existe = await prisma.adminUser.findUnique({ where: { username } });
  if (existe) {
    return new NextResponse("Ese usuario ya está en uso. Prueba con otro.", { status: 409 });
  }

  const creado = await prisma.adminUser.create({
    data: {
      username,
      name,
      email: email || null,
      passwordHash: hashPassword(password),
      role: "viewer",
      active: false,
    },
    select: { username: true },
  });

  return NextResponse.json({ username: creado.username, pendiente: true });
}
