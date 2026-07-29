import { NextRequest, NextResponse } from "next/server";
import { isAuthed, requiereOwner } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Valores con los que trabaja el gateway si nunca se han tocado. */
const POR_DEFECTO = {
  defaultProvider: "anthropic",
  defaultModel: "claude-sonnet-4-5-20250929",
  defaultRateLimit: 30,
  sessionHours: 8,
  auditRetentionDays: 90,
};

const PROVEEDORES = ["anthropic", "openai"];

/** Parámetros globales del gateway (Configuración → Gateway). */
export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) {
    return new NextResponse("No autorizado", { status: 401 });
  }
  const s = await prisma.adminSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
    select: {
      defaultProvider: true,
      defaultModel: true,
      defaultRateLimit: true,
      sessionHours: true,
      auditRetentionDays: true,
    },
  });
  return NextResponse.json({
    defaultProvider: s.defaultProvider ?? POR_DEFECTO.defaultProvider,
    defaultModel: s.defaultModel ?? POR_DEFECTO.defaultModel,
    defaultRateLimit: s.defaultRateLimit ?? POR_DEFECTO.defaultRateLimit,
    sessionHours: s.sessionHours ?? POR_DEFECTO.sessionHours,
    auditRetentionDays:
      s.auditRetentionDays ?? POR_DEFECTO.auditRetentionDays,
  });
}

export async function PATCH(req: NextRequest) {
  if (!(await requiereOwner(req))) {
    return new NextResponse(
      "Solo un propietario puede cambiar los parámetros del gateway",
      { status: 403 },
    );
  }

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const data: Record<string, unknown> = {};

  if (typeof b.defaultProvider === "string") {
    if (!PROVEEDORES.includes(b.defaultProvider)) {
      return new NextResponse("Proveedor inválido", { status: 400 });
    }
    data.defaultProvider = b.defaultProvider;
  }
  if (typeof b.defaultModel === "string") {
    data.defaultModel = b.defaultModel.trim() || null;
  }

  /** Entero dentro de un rango; fuera de él se rechaza en vez de recortarse
   *  en silencio, para que nadie crea que guardó un valor que no es. */
  function entero(v: unknown, min: number, max: number, campo: string) {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new Error(`${campo} debe ser un número entero entre ${min} y ${max}`);
    }
    return n;
  }

  try {
    const rate = entero(b.defaultRateLimit, 0, 10000, "El límite de peticiones");
    if (rate !== undefined) data.defaultRateLimit = rate;

    const horas = entero(b.sessionHours, 1, 720, "La duración de sesión");
    if (horas !== undefined) data.sessionHours = horas;

    const dias = entero(b.auditRetentionDays, 1, 3650, "La retención de auditoría");
    if (dias !== undefined) data.auditRetentionDays = dias;
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 400 });
  }

  if (Object.keys(data).length === 0) {
    return new NextResponse("Nada que actualizar", { status: 400 });
  }

  await prisma.adminSettings.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", ...data },
    update: data,
  });

  return NextResponse.json({ ok: true });
}
