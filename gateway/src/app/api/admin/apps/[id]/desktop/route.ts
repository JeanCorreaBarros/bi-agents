import { NextRequest, NextResponse } from "next/server";
import { agenteDeLaSesion } from "@/lib/propiedad";
import { prisma } from "@/lib/db";
import { generarClave, hashDeClave, prefijoVisible } from "@/lib/api-keys";

export const runtime = "nodejs";

/**
 * Código de vinculación para la app de escritorio (F11).
 *
 * Sin esto, quien instala la app tendría que teclear la dirección del gateway
 * y pegar una clave de API a mano. Con esto copia UNA cadena y ya está.
 *
 * Cada vez que se pide se crea una clave NUEVA, en vez de reutilizar una
 * existente: así cada equipo tiene la suya y se le puede cortar el acceso a
 * uno solo. Es también el motivo de que el código lleve la fecha en el
 * nombre — para reconocer después cuál es de qué máquina.
 *
 * El código va en base64, que NO es cifrado: quien lo tenga tiene la clave.
 * Se trata como lo que es, un secreto, y por eso solo se muestra al admin y
 * se puede revocar desde la tarjeta de claves.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  // Escritura: esto CREA una clave de API con acceso al agente.
  const s = await agenteDeLaSesion(req, id, { escritura: true });
  if (s instanceof NextResponse) return s;

  const app = await prisma.app.findUnique({ where: { id } });
  if (!app) return new NextResponse("Agente no encontrado", { status: 404 });

  const b = await req.json().catch(() => ({}));
  const etiqueta = String(b?.equipo ?? "").trim() || "Escritorio";

  const clave = generarClave();
  await prisma.apiConsumer.create({
    data: {
      appId: id,
      name: `${etiqueta} · ${new Date().toLocaleDateString()}`,
      keyHash: hashDeClave(clave),
      keyPrefix: prefijoVisible(clave),
    },
  });

  // La dirección pública del gateway se deduce de la propia petición: así
  // funciona igual en local que desplegado, sin configurar nada.
  const url = new URL(req.url);
  const base =
    req.headers.get("x-forwarded-host") && req.headers.get("x-forwarded-proto")
      ? `${req.headers.get("x-forwarded-proto")}://${req.headers.get("x-forwarded-host")}`
      : url.origin;

  const codigo = Buffer.from(
    JSON.stringify({ u: base, k: clave, c: app.accentColor, n: app.name }),
  ).toString("base64url");

  return NextResponse.json({ codigo, url: base });
}
