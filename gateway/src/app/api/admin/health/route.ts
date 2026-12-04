import { NextRequest, NextResponse } from "next/server";
import { sesionActual, getProfile } from "@/lib/admin-auth";
import { devPagesEnabled } from "@/lib/devgate";
import { filtroDeAgentes } from "@/lib/propiedad";
import { ajustesDelGateway } from "@/lib/ajustes";
import { findModel } from "@/lib/models";
import { prisma } from "@/lib/db";
import { EMPRESA_PRINCIPAL } from "@/lib/empresas";

/**
 * Avisos de configuración para mostrar en el panel.
 * No revela valores, solo si algo está mal configurado.
 */
export const runtime = "nodejs";

const CONTRASEÑAS_DEBILES = [
  "admin1234",
  "admin",
  "1234",
  "password",
  "cambia-esto",
];

export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });

  const avisos: { nivel: "alto" | "medio"; texto: string }[] = [];
  const { passwordSet } = await getProfile();

  // Los avisos solo aplican mientras la contraseña siga viniendo del .env.
  // Si el admin ya la cambió desde su perfil, se guarda con hash y no se
  // puede (ni se debe) inspeccionar.
  // Avisos de la plataforma (contraseña heredada, páginas de prueba): solo le
  // interesan al dueño de la plataforma, no a las empresas clientes.
  const dePlataforma = sesion.empresaId === EMPRESA_PRINCIPAL;
  if (dePlataforma && !passwordSet) {
    const pass = process.env.ADMIN_PASSWORD ?? "";
    if (!pass) {
      avisos.push({
        nivel: "alto",
        texto:
          "No hay contraseña configurada. Define ADMIN_PASSWORD o establece una desde tu perfil.",
      });
    } else if (CONTRASEÑAS_DEBILES.includes(pass.toLowerCase())) {
      avisos.push({
        nivel: "alto",
        texto:
          "Estás usando una contraseña de ejemplo. Cámbiala desde tu perfil (arriba a la derecha).",
      });
    } else if (pass.length < 10) {
      avisos.push({
        nivel: "medio",
        texto: "La contraseña del panel es corta. Usa al menos 10 caracteres.",
      });
    }
  }

  if (dePlataforma && process.env.NODE_ENV === "production" && devPagesEnabled()) {
    avisos.push({
      nivel: "alto",
      texto:
        "Las páginas de desarrollo están activas en producción (ENABLE_DEV_PAGES=true).",
    });
  }

  /* ---------- gasto del mes ----------
     El interruptor de Configuración → Notificaciones decía "avisar al superar
     el 90% de su cuota", pero no existía ninguna cuota. Ahora avisa cuando un
     agente pasa del gasto mensual que se haya fijado ahí mismo.
     Solo se miran los agentes que esta persona puede ver. */
  const { avisoCostoMensual } = await ajustesDelGateway(sesion.empresaId);
  const ajustesAviso = await prisma.adminSettings
    .findUnique({ where: { id: sesion.empresaId }, select: { avisarCuota: true } })
    .catch(() => null);

  if (ajustesAviso?.avisarCuota !== false && avisoCostoMensual > 0) {
    const desde = new Date();
    desde.setDate(1);
    desde.setHours(0, 0, 0, 0);

    const agentes = await prisma.app
      .findMany({
        where: filtroDeAgentes(sesion),
        select: { id: true, name: true, provider: true, model: true },
      })
      .catch(() => []);

    for (const a of agentes) {
      const uso = await prisma.usageLog.aggregate({
        where: { appId: a.id, createdAt: { gte: desde } },
        _sum: { inputTokens: true, outputTokens: true },
      });
      const m = findModel(a.provider, a.model);
      if (!m) continue; // modelo desconocido: no se inventa un precio

      const costo =
        ((uso._sum.inputTokens ?? 0) * m.inPrice +
          (uso._sum.outputTokens ?? 0) * m.outPrice) /
        1_000_000;

      if (costo > avisoCostoMensual) {
        avisos.push({
          nivel: "medio",
          texto: `El agente "${a.name}" lleva $${costo.toFixed(2)} este mes, por encima del aviso de $${avisoCostoMensual.toFixed(2)}.`,
        });
      }
    }
  }

  return NextResponse.json({ avisos });
}
