import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, cookieDeSesion, horasDeSesion } from "@/lib/admin-auth";
import { crearEmpresa } from "@/lib/empresas";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Registro público ("Crear cuenta").
 *
 * Cada registro es una EMPRESA nueva (un tenant): se crea la empresa, sus
 * ajustes, su suscripción de prueba y su primer usuario, que es su
 * propietario. Ese propietario solo manda dentro de su empresa; no ve nada de
 * las demás. Al terminar queda con la sesión iniciada.
 *
 * Para añadir personas a una empresa existente no se usa esto: las invita su
 * propietario desde Configuración → Usuarios.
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

  const empresa = String(b.empresa ?? "").trim();
  const username = String(b.username ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").trim();
  const email = String(b.email ?? "").trim();
  const password = String(b.password ?? "");

  if (!empresa || empresa.length > 120) {
    return new NextResponse("Escribe el nombre de tu empresa", { status: 400 });
  }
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

  // El usuario es único en toda la plataforma: se entra solo con él.
  const existe = await prisma.adminUser.findUnique({ where: { username } });
  if (existe) {
    return new NextResponse("Ese usuario ya está en uso. Prueba con otro.", { status: 409 });
  }

  const { empresa: nueva, owner } = await crearEmpresa({
    empresa,
    nombre: name,
    username,
    email: email || null,
    password,
  });

  const sesion = {
    id: owner.id,
    username: owner.username,
    name,
    role: "owner" as const,
    legado: false,
    empresaId: nueva.id,
  };
  const res = NextResponse.json({ username: owner.username, empresa: nueva.nombre, sesion: true });
  res.cookies.set(ADMIN_COOKIE, await cookieDeSesion(sesion), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * (await horasDeSesion(nueva.id)),
  });
  return res;
}
