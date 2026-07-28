import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { isAuthed } from "@/lib/admin-auth";

export const runtime = "nodejs";

/**
 * Qué instaladores hay disponibles para descargar.
 *
 * Se mira la carpeta `public/descargas` en tiempo de ejecución en vez de
 * dar por hecho que están: si falta uno, el panel oculta ese botón en lugar
 * de ofrecer una descarga que daría 404.
 *
 * Los nombres son fijos a propósito. Si llevaran la versión, cada compilación
 * obligaría a tocar el código del panel.
 */
const CARPETA = path.join(process.cwd(), "public", "descargas");

const ARCHIVOS = [
  { id: "win", nombre: "AgenteOrbe-Setup-win.exe", sistema: "Windows" },
  { id: "mac", nombre: "AgenteOrbe-Setup-mac.dmg", sistema: "macOS" },
];

export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });

  const disponibles = ARCHIVOS.map((a) => {
    try {
      const st = fs.statSync(path.join(CARPETA, a.nombre));
      return {
        ...a,
        url: `/descargas/${a.nombre}`,
        mb: Math.round(st.size / 1048576),
        fecha: st.mtime.toISOString(),
      };
    } catch {
      return null; // no está: no se ofrece
    }
  }).filter(Boolean);

  return NextResponse.json({ instaladores: disponibles });
}
