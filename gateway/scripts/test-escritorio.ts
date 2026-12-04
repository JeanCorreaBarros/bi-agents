import { NextRequest } from "next/server";
import { prisma } from "../src/lib/db";
import { hashDeClave } from "../src/lib/api-keys";

let f = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "OK   " : "FALLA"} ${m}`); if (!c) f++; };

(async () => {
  const { POST } = await import("../src/app/api/admin/apps/[id]/desktop/route");
  const app = await prisma.app.create({
    data: { slug: `_t_esc_${Date.now()}`, name: "Agente Escritorio", provider: "openai",
      model: "gpt-5-nano", systemPrompt: "", appToken: `app_e_${Date.now()}`, accentColor: "#10b981" },
  });
  const params = { params: Promise.resolve({ id: app.id }) };

  const pedir = (cookie: string, body: unknown) =>
    POST(
      new NextRequest("https://mi-gateway.com/api/admin/apps/x/desktop", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
        body: JSON.stringify(body),
      }),
      params,
    );

  try {
    ok((await pedir("", {})).status === 401, "sin sesión de administrador → 401");
    ok((await pedir("admin_session=inventado", {})).status === 401, "con cookie falsa → 401");

    process.env.ADMIN_PASSWORD = "clave-de-prueba";
    const { cookieDeSesion } = await import("../src/lib/admin-auth");
    const cookie = `admin_session=${await cookieDeSesion({ id: "legacy", username: "admin", name: "Administrador", role: "owner", legado: true, empresaId: "principal" })}`;

    const r = await pedir(cookie, { equipo: "Portátil de Jean" });
    ok(r.status === 200, "con sesión, genera el código");

    const { codigo } = await r.json();
    const d = JSON.parse(Buffer.from(codigo, "base64url").toString("utf8"));
    ok(d.u === "https://mi-gateway.com", "trae la dirección del gateway");
    ok(typeof d.k === "string" && d.k.startsWith("agk_"), "trae una clave de API");
    ok(d.c === "#10b981", "trae el color del agente");
    ok(d.n === "Agente Escritorio", "trae el nombre del agente");

    const consumer = await prisma.apiConsumer.findUnique({ where: { keyHash: hashDeClave(d.k) } });
    ok(!!consumer, "la clave del código está registrada");
    ok(consumer?.appId === app.id, "y pertenece a este agente");
    ok(!!consumer?.name.includes("Portátil de Jean"), "con el nombre del equipo, para reconocerla");

    const d2 = JSON.parse(Buffer.from((await (await pedir(cookie, {})).json()).codigo, "base64url").toString("utf8"));
    ok(d2.k !== d.k, "cada código genera una clave DISTINTA (un equipo, una clave)");
    ok((await prisma.apiConsumer.count({ where: { appId: app.id } })) === 2, "quedan las dos registradas");

    const { POST: v1 } = await import("../src/app/v1/chat/completions/route");
    const resp = await v1(new Request("https://g/v1/chat/completions", {
      method: "POST", headers: { Authorization: `Bearer ${d.k}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hola" }] }),
    }));
    ok(resp.status !== 401, "la clave del código funciona en la API (no da 401)");
  } finally {
    await prisma.app.delete({ where: { id: app.id } }).catch(() => {});
    console.log("\nlimpieza: app de pruebas eliminada");
  }

  console.log(f === 0 ? "\nTODO OK" : `\n${f} FALLOS`);
  await prisma.$disconnect();
  process.exit(f ? 1 : 0);
})();
