/**
 * Registro y agregación de consumo de tokens (contador de dev, F2+).
 */

import { prisma } from "./db";

type UsageLike = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

/** Guarda el consumo de una petición. */
export async function logUsage(appId: string, usage: UsageLike, userKey?: string) {
  const inp = usage.inputTokens ?? 0;
  const out = usage.outputTokens ?? 0;
  const tot = usage.totalTokens ?? inp + out;
  await prisma.usageLog.create({
    data: {
      appId,
      inputTokens: inp,
      outputTokens: out,
      totalTokens: tot,
      userKey: userKey || null,
    },
  });
}

/** Totales acumulados de una app. */
export async function usageTotals(appId: string) {
  const agg = await prisma.usageLog.aggregate({
    where: { appId },
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
    _count: true,
  });
  return {
    requests: agg._count,
    inputTokens: agg._sum.inputTokens ?? 0,
    outputTokens: agg._sum.outputTokens ?? 0,
    totalTokens: agg._sum.totalTokens ?? 0,
  };
}
