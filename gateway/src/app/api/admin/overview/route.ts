import { NextRequest, NextResponse } from "next/server";
import { sesionActual } from "@/lib/admin-auth";
import { filtroDeAgentes } from "@/lib/propiedad";
import { prisma } from "@/lib/db";
import { findModel } from "@/lib/models";

export const runtime = "nodejs";

/**
 * Resumen para la portada del panel: una fila por agente con lo que de verdad
 * dice cómo va — si está listo para responder, cuánto se ha usado, cuánto
 * lleva gastado y cuándo fue la última vez.
 *
 * Todo son cifras agregadas. El contenido de las conversaciones no sale de
 * aquí (ver la guía de historial).
 */
export async function GET(req: NextRequest) {
  const sesion = await sesionActual(req);
  if (!sesion) {
    return new NextResponse("No autorizado", { status: 401 });
  }

  const apps = await prisma.app.findMany({
    where: filtroDeAgentes(sesion), // el resumen tampoco mezcla agentes ajenos
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      accentColor: true,
      persona: true,
      provider: true,
      model: true,
      active: true,
      showUsage: true,
      apiKeys: { select: { provider: true } },
      _count: { select: { tools: true, mcpServers: true, rules: true } },
    },
  });

  const filas = await Promise.all(
    apps.map(async (a) => {
      const [uso, conversaciones, mensajes, llamadas, ultimaConv, ultimaTool] =
        await Promise.all([
          prisma.usageLog.aggregate({
            where: { appId: a.id },
            _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
          }),
          prisma.conversation.count({ where: { appId: a.id } }),
          prisma.message.count({ where: { conversation: { appId: a.id } } }),
          prisma.toolCallLog.count({ where: { appId: a.id } }),
          prisma.conversation.findFirst({
            where: { appId: a.id },
            orderBy: { updatedAt: "desc" },
            select: { updatedAt: true },
          }),
          prisma.toolCallLog.findFirst({
            where: { appId: a.id },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
          }),
        ]);

      const entrada = uso._sum.inputTokens ?? 0;
      const salida = uso._sum.outputTokens ?? 0;
      const total = uso._sum.totalTokens ?? 0;

      // La última señal de vida es la más reciente de las dos.
      const fechas = [ultimaConv?.updatedAt, ultimaTool?.createdAt].filter(
        Boolean,
      ) as Date[];
      const ultimaActividad = fechas.length
        ? new Date(Math.max(...fechas.map((d) => d.getTime()))).toISOString()
        : null;

      return {
        id: a.id,
        name: a.name,
        slug: a.slug,
        accentColor: a.accentColor,
        persona: a.persona,
        provider: a.provider,
        model: a.model,
        active: a.active,
        /** Sin clave del proveedor no puede responder, aunque esté activo. */
        listo: a.apiKeys.some((k) => k.provider === a.provider),
        herramientas: a._count.tools,
        servidoresMcp: a._count.mcpServers,
        reglas: a._count.rules,
        conversaciones,
        mensajes,
        llamadasHerramienta: llamadas,
        tokens: total,
        /** Solo tiene sentido si el contador está activo. */
        contadorActivo: a.showUsage,
        // Aquí sí se sabe cuántos tokens fueron de entrada y cuántos de
        // salida, así que el costo es exacto y no la estimación 70/30 que
        // usa el panel cuando solo tiene el total.
        costo: (() => {
          const m = findModel(a.provider, a.model);
          if (!m || total === 0) return 0;
          return (entrada * m.inPrice + salida * m.outPrice) / 1_000_000;
        })(),
        ultimaActividad,
      };
    }),
  );

  return NextResponse.json({ agentes: filas });
}
