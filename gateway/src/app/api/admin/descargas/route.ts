import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";

export const runtime = "nodejs";

/**
 * Qué instaladores de la app de escritorio hay para descargar.
 *
 * Viven en las Releases de GitHub del repo del widget y la app de escritorio,
 * no dentro del gateway: así cada versión se publica sin redesplegar nada.
 * Se pregunta a GitHub por la última Release y se ofrecen solo los archivos
 * que de verdad están, para no dar un enlace que termine en 404.
 *
 * Los nombres son fijos a propósito (los pone electron-builder, ver
 * desktop/package.json): con ellos también funciona el enlace directo
 * /releases/latest/download/<archivo>, que siempre apunta a la última.
 */
const REPO_ESCRITORIO = "JeanCorreaBarros/bi-agentsWidget";

const ARCHIVOS = [
  { id: "win", nombre: "BiAgents-Setup-win.exe", sistema: "Windows" },
  { id: "mac", nombre: "BiAgents-mac.dmg", sistema: "macOS" },
];

type Asset = { name: string; size: number; updated_at: string; browser_download_url: string };

export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });

  let assets: Asset[] = [];
  let version: string | null = null;
  /** true = GitHub contestó de verdad (con la release o con "no hay ninguna"). */
  let respondio = false;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO_ESCRITORIO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "bi-agents-gateway" },
      // GitHub limita las consultas sin token: con esto se pregunta como
      // mucho cada 10 minutos, no en cada visita al panel.
      next: { revalidate: 600 },
    });
    respondio = r.ok || r.status === 404;
    if (r.ok) {
      const d = await r.json();
      assets = Array.isArray(d.assets) ? d.assets : [];
      version = typeof d.tag_name === "string" ? d.tag_name : null;
    }
  } catch {
    /* sin conexión con GitHub: el panel dice que no hay instalador */
  }

  // Plan B: si la API no contestó (límite de consultas sin token, sin red…),
  // se mira directamente el enlace de descarga, que no tiene ese límite.
  // Existe si, siguiendo las redirecciones, el archivo responde (si no, 404);
  // así no se dice "no hay versión"
  // cuando sí la hay.
  if (!respondio) {
    const hay = await Promise.all(
      ARCHIVOS.map(async (a) => {
        try {
          const r = await fetch(`https://github.com/${REPO_ESCRITORIO}/releases/latest/download/${a.nombre}`, {
            method: "HEAD",
            redirect: "follow",
            next: { revalidate: 600 },
          });
          return r.ok;
        } catch {
          return false;
        }
      }),
    );
    assets = ARCHIVOS.filter((_, i) => hay[i]).map((a) => ({ name: a.nombre, size: 0, updated_at: "", browser_download_url: "" }));
  }

  const instaladores = ARCHIVOS.flatMap((a) => {
    const asset = assets.find((x) => x.name === a.nombre);
    if (!asset) return [];
    return [
      {
        ...a,
        url: `https://github.com/${REPO_ESCRITORIO}/releases/latest/download/${a.nombre}`,
        mb: asset.size ? Math.round(asset.size / 1048576) : null,
        fecha: asset.updated_at || null,
      },
    ];
  });

  return NextResponse.json({
    instaladores,
    version,
    releases: `https://github.com/${REPO_ESCRITORIO}/releases`,
  });
}
