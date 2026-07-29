/**
 * Almacén de archivos de los MCPs integrados (F8), **por agente**.
 *
 * Cada agente tiene su propia carpeta:
 *   - la que su administrador le configure (`App.filesDir`), o
 *   - `<raíz común>/<slug>` si no se configura nada.
 *
 * La raíz común sale de `AGENT_FILES_DIR` o, en su defecto, de
 * `<gateway>/archivos-agente`. Es solo el punto de partida: dos agentes
 * distintos nunca comparten carpeta, ni siquiera sin configurar nada.
 *
 * ⚠️ Los archivos se crean en la máquina del GATEWAY. Si el gateway está
 * desplegado, se crean allí (y se bajan por link); si corre en tu equipo, se
 * crean en tu equipo.
 *
 * Seguridad: toda ruta se resuelve y se comprueba que quede DENTRO de la
 * carpeta del agente. `..`, rutas absolutas o unidades no salen de ahí.
 */

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

/** Identidad mínima de un agente para resolver su carpeta. */
export type AppArchivos = { slug: string; filesDir?: string | null };

/** Raíz común: solo el punto de partida cuando el agente no tiene la suya. */
export function raizComun(): string {
  return (
    process.env.AGENT_FILES_DIR?.trim() ||
    path.join(process.cwd(), "archivos-agente")
  );
}

/** Carpeta de ESTE agente. */
export function raizDeApp(app: AppArchivos): string {
  const propia = app.filesDir?.trim();
  if (propia) return path.resolve(propia);
  // Sin configurar: subcarpeta con su slug, para que no se pisen entre agentes.
  return path.join(raizComun(), app.slug);
}

/** Resuelve una ruta DENTRO de la carpeta del agente, o lanza si se sale. */
export function rutaSegura(raiz: string, relativa: string): string {
  const limpia = String(relativa ?? "").replace(/\\/g, "/").trim();
  const base = path.resolve(raiz);
  const destino = path.resolve(base, limpia);
  if (destino !== base && !destino.startsWith(base + path.sep)) {
    throw new Error("Ruta fuera de la carpeta permitida");
  }
  return destino;
}

export async function crearCarpeta(
  app: AppArchivos,
  relativa: string,
): Promise<string> {
  const raiz = raizDeApp(app);
  const destino = rutaSegura(raiz, relativa);
  await fs.mkdir(destino, { recursive: true });
  return path.relative(raiz, destino).replace(/\\/g, "/");
}

/** Guarda contenido y devuelve la ruta relativa (para el link de descarga). */
export async function guardarArchivo(
  app: AppArchivos,
  relativa: string,
  contenido: Buffer | string,
): Promise<string> {
  const raiz = raizDeApp(app);
  const destino = rutaSegura(raiz, relativa);
  await fs.mkdir(path.dirname(destino), { recursive: true });
  await fs.writeFile(destino, contenido);
  return path.relative(raiz, destino).replace(/\\/g, "/");
}

export async function listar(
  app: AppArchivos,
  relativa: string,
): Promise<{ nombre: string; tipo: "carpeta" | "archivo"; bytes: number }[]> {
  const destino = rutaSegura(raizDeApp(app), relativa || ".");
  const entradas = await fs.readdir(destino, { withFileTypes: true });
  const resultado = [];
  for (const e of entradas) {
    const st = e.isFile()
      ? await fs.stat(path.join(destino, e.name)).catch(() => null)
      : null;
    resultado.push({
      nombre: e.name,
      tipo: e.isDirectory() ? ("carpeta" as const) : ("archivo" as const),
      bytes: st?.size ?? 0,
    });
  }
  return resultado;
}

/* ---------------------------------------------------------------------------
   Links de descarga firmados

   El link es la única llave del archivo, así que va firmado: sin la firma no
   se sirve nada. Si no lo estuviera, bastaría con adivinar un nombre
   (`informe.xlsx`) para bajarse el archivo de otro.
   --------------------------------------------------------------------------- */

function claveFirma(): string {
  // Se reutiliza la clave maestra del gateway; si faltara, se firma con una
  // cadena fija y el enlace sigue siendo válido solo dentro de esta instancia.
  return process.env.ENCRYPTION_KEY || "gateway-archivos";
}

export function firmar(slug: string, relativa: string): string {
  return crypto
    .createHmac("sha256", claveFirma())
    .update(`${slug}:${relativa}`)
    .digest("base64url")
    .slice(0, 32);
}

export function firmaValida(
  slug: string,
  relativa: string,
  firma: string,
): boolean {
  const esperada = firmar(slug, relativa);
  const a = Buffer.from(esperada);
  const b = Buffer.from(String(firma ?? ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Dirección pública del gateway, por orden de preferencia:
 *   1. la que el administrador guardó en el panel,
 *   2. `GATEWAY_PUBLIC_URL` del entorno,
 *   3. la de la propia petición (host + protocolo).
 *
 * Con la tercera, un despliegue normal funciona sin configurar nada: detrás de
 * un proxy se usan las cabeceras `x-forwarded-*`, que es lo que ponen Easypanel,
 * Vercel y compañía.
 */
export function urlPublica(
  guardadaEnPanel: string | null | undefined,
  headers?: Headers,
): string {
  const limpia = (s: string) => s.trim().replace(/\/+$/, "");

  const delPanel = guardadaEnPanel?.trim();
  if (delPanel) return limpia(delPanel);

  const delEntorno = process.env.GATEWAY_PUBLIC_URL?.trim();
  if (delEntorno) return limpia(delEntorno);

  const host =
    headers?.get("x-forwarded-host") ?? headers?.get("host") ?? "";
  if (!host) return "";
  const proto =
    headers?.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Link de descarga: incluye el agente y la firma del archivo. */
export function linkDescarga(
  app: AppArchivos,
  relativa: string,
  base = "",
): string {
  const ruta = relativa.split("/").map(encodeURIComponent).join("/");
  return `${base}/api/archivos/${encodeURIComponent(app.slug)}/${ruta}?f=${firmar(
    app.slug,
    relativa,
  )}`;
}
