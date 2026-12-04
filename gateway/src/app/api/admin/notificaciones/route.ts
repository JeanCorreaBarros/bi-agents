import { NextRequest, NextResponse } from "next/server";
import { requiereOwner, sesionActual } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Notificaciones y webhooks (Configuración → Notificaciones). */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  const s = await prisma.adminSettings.upsert({
    where: { id: sesion.empresaId },
    update: {},
    create: { id: sesion.empresaId },
    select: {
      webhookUrl: true,
      avisarCuota: true,
      guardarTrazaMcp: true,
    },
  });
  return NextResponse.json({
    webhookUrl: s.webhookUrl ?? "",
    avisarCuota: s.avisarCuota,
    guardarTrazaMcp: s.guardarTrazaMcp,
  });
}

export async function PATCH(req: NextRequest) {
  const sesion = await requiereOwner(req);
  if (!sesion) {
    return new NextResponse(
      "Solo un propietario puede cambiar las notificaciones",
      { status: 403 },
    );
  }

  const b = await req.json().catch(() => null);
  if (!b) return new NextResponse("Body inválido", { status: 400 });

  const data: Record<string, unknown> = {};

  if (typeof b.webhookUrl === "string") {
    const url = b.webhookUrl.trim();
    // Se valida en vez de aceptar cualquier cosa: un webhook mal escrito no
    // da error en ningún sitio, simplemente nunca llega.
    if (url && !/^https?:\/\//i.test(url)) {
      return new NextResponse(
        "La URL del webhook debe empezar por http:// o https://",
        { status: 400 },
      );
    }
    data.webhookUrl = url || null;
  }
  if (typeof b.avisarCuota === "boolean") data.avisarCuota = b.avisarCuota;
  if (typeof b.guardarTrazaMcp === "boolean") {
    data.guardarTrazaMcp = b.guardarTrazaMcp;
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
