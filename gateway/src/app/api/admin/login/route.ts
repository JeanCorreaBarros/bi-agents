import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  cookieDeSesion,
  verificarAcceso,
  hayUsuarios,
  horasDeSesion,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

/**
 * Entrar al panel con usuario y contraseña.
 *
 * Mientras no exista ningún usuario creado, el nombre se ignora y basta la
 * contraseña de siempre — así una actualización no deja a nadie fuera.
 */
export async function POST(req: NextRequest) {
  let username = "";
  let password = "";
  try {
    const b = await req.json();
    username = String(b?.username ?? "");
    password = String(b?.password ?? "");
  } catch {
    return new NextResponse("Body inválido", { status: 400 });
  }

  const r = await verificarAcceso(username, password);
  if (!r.ok) {
    // Un solo mensaje para usuario inexistente y contraseña mala: probar
    // nombres no debe servir para averiguar quién tiene cuenta. La
    // suspensión sí se dice, pero solo a quien acertó la contraseña.
    return r.motivo === "suspendida"
      ? new NextResponse("La cuenta de tu empresa está suspendida. Contacta con soporte.", { status: 403 })
      : new NextResponse("Usuario o contraseña incorrectos", { status: 401 });
  }
  const sesion = r.sesion;

  const res = NextResponse.json({
    ok: true,
    name: sesion.name,
    role: sesion.role,
    modoLegado: sesion.legado,
  });
  res.cookies.set(ADMIN_COOKIE, await cookieDeSesion(sesion), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    // La duración se configura en Configuración → Gateway.
    maxAge: 60 * 60 * (await horasDeSesion(sesion.empresaId)),
  });
  return res;
}

/** GET: el login pregunta si ya hay usuarios, para explicar qué escribir. */
export async function GET() {
  return NextResponse.json({ hayUsuarios: await hayUsuarios() });
}
