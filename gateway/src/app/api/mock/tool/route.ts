/**
 * Endpoint MOCK para probar el tool calling (F2) sin montar una app real.
 *
 * El gateway llama a las herramientas con POST { args }. Este mock devuelve
 * datos de ejemplo según el nombre de campo que reciba, para que puedas crear
 * una herramienta en /admin apuntando aquí y ver el flujo completo.
 *
 * Ej de tool en /admin:
 *   endpoint: http://localhost:3000/api/mock/tool
 *   schema:   {"type":"object","properties":{"ciudad":{"type":"string"}},"required":["ciudad"]}
 */
export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const args = (body?.args ?? {}) as Record<string, unknown>;

  // Respuesta de ejemplo: eco de los argumentos + algún dato "consultado".
  return Response.json({
    ok: true,
    recibido: args,
    datos_ejemplo: {
      resultado: `Consulta simulada con ${JSON.stringify(args)}`,
      timestamp: new Date().toISOString(),
    },
  });
}
