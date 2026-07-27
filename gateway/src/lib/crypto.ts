/**
 * Cifrado de secretos en reposo (AES-256-GCM).
 *
 * Se usa para guardar las API keys de los proveedores cifradas en la BD.
 * La clave maestra viene de env `ENCRYPTION_KEY` (32 bytes en base64).
 * Nunca se guarda ni se loguea la key en claro.
 *
 * Formato del texto cifrado: "iv.tag.ciphertext" (cada parte en base64).
 */

import crypto from "crypto";

const ALG = "aes-256-gcm";

function masterKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "Falta ENCRYPTION_KEY en el entorno (32 bytes en base64).",
    );
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error(
      "ENCRYPTION_KEY debe ser exactamente 32 bytes codificados en base64.",
    );
  }
  return buf;
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALG, masterKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, enc].map((b) => b.toString("base64")).join(".");
}

export function decrypt(payload: string): string {
  const [ivB64, tagB64, encB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !encB64) {
    throw new Error("Texto cifrado con formato inválido.");
  }
  const decipher = crypto.createDecipheriv(
    ALG,
    masterKey(),
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(encB64, "base64")),
    decipher.final(),
  ]);
  return dec.toString("utf8");
}
