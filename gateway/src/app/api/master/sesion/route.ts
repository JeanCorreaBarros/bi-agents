import { NextRequest, NextResponse } from "next/server";
import {
  MASTER_COOKIE,
  bloqueado,
  cookieMaster,
  esMaster,
  ipDe,
  masterConfigurado,
  registrarFallo,
  verificarMaster,
} from "@/lib/master-auth";

export const runtime = "nodejs";

/** ¿Hay sesión de superadministrador? */
export async function GET(req: NextRequest) {
  return NextResponse.json({ ok: esMaster(req), configurado: masterConfigurado() });
}

/** Entrar a /master. */
export async function POST(req: NextRequest) {
  if (!masterConfigurado()) {
    return new NextResponse("/master no está configurado (MASTER_USER y MASTER_PASSWORD)", { status: 503 });
  }
  const ip = ipDe(req);
  if (bloqueado(ip)) {
    return new NextResponse("Demasiados intentos. Espera 15 minutos.", { status: 429 });
  }
  const b = await req.json().catch(() => null);
  if (!verificarMaster(String(b?.user ?? ""), String(b?.password ?? ""))) {
    registrarFallo(ip);
    return new NextResponse("Credenciales incorrectas", { status: 401 });
  }
  const { valor, maxAge } = cookieMaster();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(MASTER_COOKIE, valor, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  return res;
}

/** Salir. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(MASTER_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
