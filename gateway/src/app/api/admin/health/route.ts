import { NextRequest, NextResponse } from "next/server";
import { isAuthed, getProfile } from "@/lib/admin-auth";
import { devPagesEnabled } from "@/lib/devgate";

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
  if (!(await isAuthed(req))) return new NextResponse("No autorizado", { status: 401 });

  const avisos: { nivel: "alto" | "medio"; texto: string }[] = [];
  const { passwordSet } = await getProfile();

  // Los avisos solo aplican mientras la contraseña siga viniendo del .env.
  // Si el admin ya la cambió desde su perfil, se guarda con hash y no se
  // puede (ni se debe) inspeccionar.
  if (!passwordSet) {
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

  if (process.env.NODE_ENV === "production" && devPagesEnabled()) {
    avisos.push({
      nivel: "alto",
      texto:
        "Las páginas de desarrollo están activas en producción (ENABLE_DEV_PAGES=true).",
    });
  }

  return NextResponse.json({ avisos });
}
