/**
 * Claves de API para quien consume tus agentes desde fuera (F10).
 *
 * Diferencia con el `appToken`:
 *   - appToken: uno por agente, el que usa TU proxy. Si se filtra, hay que
 *     rotarlo y todas tus apps dejan de funcionar hasta que lo cambies.
 *   - ApiConsumer: una por cliente. Si uno se porta mal o pierde la suya, se
 *     revoca solo la suya y los demás siguen.
 *
 * La clave NUNCA se guarda. Se guarda su SHA-256 y se enseña una sola vez, al
 * crearla. Si alguien se lleva la base de datos, no se lleva claves usables.
 *
 * Se usa SHA-256 y no scrypt (que sí usamos para la contraseña del panel)
 * porque estas claves son aleatorias de 32 bytes: no hay nada que adivinar por
 * fuerza bruta, y en cambio sí importa que la comprobación sea rápida, porque
 * ocurre en CADA petición a la API.
 */

import crypto from "crypto";
import { prisma } from "./db";
import type { AppWithKeys } from "./apps";

const PREFIJO = "agk_"; // "agent gateway key"

export function generarClave(): string {
  return PREFIJO + crypto.randomBytes(24).toString("base64url");
}

export function hashDeClave(clave: string): string {
  return crypto.createHash("sha256").update(clave).digest("hex");
}

/** Lo que se muestra en la lista: "agk_a1b2c3…" */
export function prefijoVisible(clave: string): string {
  return clave.slice(0, 12) + "…";
}

/**
 * Resuelve el agente al que da acceso una clave, o null.
 *
 * También marca cuándo se usó por última vez, que es lo que permite detectar
 * claves olvidadas y darlas de baja.
 */
export async function appPorClaveApi(
  clave: string,
): Promise<AppWithKeys | null> {
  if (!clave || !clave.startsWith(PREFIJO)) return null;

  const consumer = await prisma.apiConsumer.findUnique({
    where: { keyHash: hashDeClave(clave) },
    include: {
      app: {
        include: {
          apiKeys: true,
          tools: true,
          mcpServers: true,
          empresa: { select: { estado: true } },
        },
      },
    },
  });

  if (!consumer || !consumer.enabled || !consumer.app.active) return null;
  // Empresa suspendida desde /master: sus agentes no responden.
  if (consumer.app.empresa && consumer.app.empresa.estado !== "activa") return null;

  // Sin await: registrar el uso no debe retrasar la respuesta.
  prisma.apiConsumer
    .update({
      where: { id: consumer.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return consumer.app as AppWithKeys;
}

/** Saca la clave de la cabecera, aceptando las dos formas habituales. */
export function claveDePeticion(req: Request): string {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  // Algunos clientes mandan la clave sin el prefijo Bearer.
  return auth.trim() || (req.headers.get("x-api-key") ?? "").trim();
}
