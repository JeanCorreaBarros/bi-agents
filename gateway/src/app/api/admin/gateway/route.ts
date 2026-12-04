import { NextRequest, NextResponse } from "next/server";
import { requiereOwner, sesionActual } from "@/lib/admin-auth";
import { ajustesDelGateway } from "@/lib/ajustes";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const PROVEEDORES = ["anthropic", "openai"];

/**
 * Parámetros globales del gateway (Configuración → Gateway).
 *
 * Los valores por defecto ya no viven aquí: los pone `ajustesDelGateway`,
 * que es el mismo sitio del que los lee el alta de un agente. Tenerlos por
 * duplicado era la razón de que la pantalla dijera una cosa y el agente
 * naciera con otra.
 */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  return NextResponse.json(await ajustesDelGateway(sesion.empresaId));
}

export async function PATCH(req: NextRequest) {
  const sesion = await requiereOwner(req);
  if (!sesion) {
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

    // Gasto mensual por agente que dispara el aviso. Admite decimales
    // (hay agentes que gastan céntimos), así que no pasa por `entero`.
    if (b.avisoCostoMensual !== undefined) {
      const n = Number(b.avisoCostoMensual);
      if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
        throw new Error("El aviso de gasto debe ser un número entre 0 y 1000000");
      }
      data.avisoCostoMensual = n;
    }
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 400 });
  }

  if (Object.keys(data).length === 0) {
    return new NextResponse("Nada que actualizar", { status: 400 });
  }

  await prisma.adminSettings.upsert({
    where: { id: sesion.empresaId },
    create: { id: sesion.empresaId, ...data },
    update: data,
  });

  return NextResponse.json({ ok: true });
}
