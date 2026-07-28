/**
 * Pruebas de la superficie pública de la API.
 *
 * Cubren todo lo que ocurre ANTES de llamar al proveedor: autenticación,
 * agente apagado, moderación de entrada, límites. Nada de esto gasta tokens,
 * así que se puede correr siempre.
 *
 * Sirven de red de seguridad: si mañana se reorganiza el chat por dentro,
 * estas pruebas dicen si el comportamiento visible cambió.
 */

import { prisma } from "../src/lib/db";
import { encrypt } from "../src/lib/crypto";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

(async () => {
  const { POST, GET } = await import("../src/app/api/chat/route");

  const app = await prisma.app.create({
    data: {
      slug: `_test_api_${Date.now()}`,
      name: "Test API",
      provider: "openai",
      model: "gpt-5-nano",
      systemPrompt: "Eres un asistente.",
      appToken: `app_testapi_${Date.now()}`,
      moderationMaxChars: 30,
      moderationBlocklist: "prohibido",
      historyDays: 0,
    },
  });

  const pedir = (body: unknown, token = app.appToken, extra: HeadersInit = {}) =>
    POST(
      new Request("https://g/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-app-token": token,
          ...extra,
        },
        body: JSON.stringify(body),
      }),
    );

  const msg = (t: string) => ({ messages: [{ role: "user", content: t }] });

  try {
    /* ============ Autenticación ============ */
    console.log("\n--- autenticación ---");

    ok((await pedir(msg("hola"), "token-falso")).status === 401, "token inválido → 401");
    ok((await pedir(msg("hola"), "")).status === 401, "sin token → 401");

    await prisma.app.update({ where: { id: app.id }, data: { active: false } });
    const apagado = await pedir(msg("hola"));
    ok(apagado.status === 403, "agente desactivado → 403 (no 401)");
    ok(
      (await apagado.text()).includes("desactivado"),
      "y lo dice claramente, no confunde con un token malo",
    );
    await prisma.app.update({ where: { id: app.id }, data: { active: true } });

    /* ============ Cuerpo inválido ============ */
    console.log("\n--- cuerpo ---");

    ok((await pedir({})).status === 400, "sin 'messages' → 400");
    ok((await pedir({ messages: [] })).status === 400, "lista vacía → 400");

    /* ============ Sin clave de proveedor ============ */
    // Va antes que la moderación a propósito: el chat comprueba la
    // configuración primero, así que mientras no haya clave no se llega a
    // los filtros.
    console.log("\n--- configuración ---");

    const sinClave = await pedir(msg("hola"));
    ok(sinClave.status === 400, "sin clave de proveedor → 400");
    ok(
      (await sinClave.text()).includes("no tiene key"),
      "y dice cuál es el problema",
    );

    /* ============ Moderación de entrada ============ */
    console.log("\n--- moderación ---");

    // Ya con clave (falsa, pero nunca se llega a usarla: la moderación corta
    // antes de hablar con el proveedor).
    await prisma.appApiKey.create({
      data: {
        appId: app.id,
        provider: "openai",
        keyCipher: encrypt("sk-clave-de-prueba-que-no-se-usa"),
      },
    });

    const largo = await pedir(msg("x".repeat(50)));
    ok(largo.status === 200, "mensaje muy largo responde 200, no un error");
    ok(
      (await largo.text()).includes("demasiado largo"),
      "y el usuario ve una explicación en el chat",
    );

    const vetado = await pedir(msg("esto es prohibido"));
    ok(
      (await vetado.text()).includes("No puedo ayudarte"),
      "un término bloqueado no llega al modelo",
    );

    /* ============ API compatible con OpenAI (F10) ============ */
    console.log("\n--- API compatible con OpenAI ---");

    const { POST: v1 } = await import('../src/app/v1/chat/completions/route');
    const { GET: modelos } = await import('../src/app/v1/models/route');
    const { generarClave, hashDeClave, prefijoVisible } = await import('../src/lib/api-keys');

    const clave = generarClave();
    ok(clave.startsWith('agk_') && clave.length > 30, 'la clave generada tiene prefijo y longitud');

    const consumer = await prisma.apiConsumer.create({
      data: { appId: app.id, name: 'Cliente de prueba', keyHash: hashDeClave(clave), keyPrefix: prefijoVisible(clave) },
    });
    ok(!(await prisma.apiConsumer.findFirst({ where: { id: consumer.id } }))!.keyHash.includes(clave),
       'la clave NO se guarda en claro, solo su huella');

    const apiPedir = (k: string, body: unknown) =>
      v1(new Request('https://g/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + k },
        body: JSON.stringify(body),
      }));

    ok((await apiPedir('agk_inventada', msg('hola'))).status === 401, 'clave inválida → 401');
    ok((await apiPedir('', msg('hola'))).status === 401, 'sin clave → 401');

    const errJson = await (await apiPedir('agk_x', msg('hola'))).json();
    ok(!!errJson.error?.message && !!errJson.error?.type, 'el error tiene la forma que espera un cliente de OpenAI');

    // Moderación: se devuelve como respuesta del asistente, no como error
    const modApi = await apiPedir(clave, msg('esto es prohibido'));
    const modBody = await modApi.json();
    ok(modApi.status === 200, 'un mensaje filtrado responde 200');
    ok(modBody.object === 'chat.completion', 'con el objeto del protocolo');
    ok(modBody.choices[0].message.role === 'assistant', 'como mensaje del asistente');
    ok(modBody.choices[0].message.content.includes('No puedo ayudarte'), 'con el texto del filtro');
    ok(modBody.model === app.model, 'informa del modelo que usa DE VERDAD el agente');

    // El cliente no puede elegir modelo ni temperatura
    const conModelo = await apiPedir(clave, { ...msg('esto es prohibido'), model: 'gpt-4o', temperature: 2 });
    ok((await conModelo.json()).model === app.model, 'ignora el modelo que pida el cliente');

    // Streaming en formato SSE
    const st = await apiPedir(clave, { ...msg('esto es prohibido'), stream: true });
    ok(
      Boolean(st.headers.get("Content-Type")?.includes("text/event-stream")),
      "con stream:true devuelve SSE",
    );
    const txt = await st.text();
    ok(txt.includes('chat.completion.chunk'), 'los trozos llevan el objeto correcto');
    ok(txt.includes('data: [DONE]'), 'cierra con [DONE] (si no, el cliente se cuelga)');

    // /v1/models
    const lm = await modelos(new Request('https://g/v1/models', { headers: { Authorization: 'Bearer ' + clave } }));
    const lmd = await lm.json();
    ok(lm.status === 200 && lmd.data[0].id === app.slug, '/v1/models devuelve el agente');
    ok(!JSON.stringify(lmd).includes(app.model), 'sin revelar el modelo real que hay debajo');
    ok((await modelos(new Request('https://g/v1/models'))).status === 401, '/v1/models sin clave → 401');

    // Revocar
    await prisma.apiConsumer.update({ where: { id: consumer.id }, data: { enabled: false } });
    ok((await apiPedir(clave, msg('hola'))).status === 401, 'una clave desactivada deja de funcionar');

    // Agente apagado → sus claves tampoco valen
    await prisma.apiConsumer.update({ where: { id: consumer.id }, data: { enabled: true } });
    await prisma.app.update({ where: { id: app.id }, data: { active: false } });
    ok((await apiPedir(clave, msg('hola'))).status === 401, 'con el agente apagado, la clave no sirve');
    await prisma.app.update({ where: { id: app.id }, data: { active: true } });

    /* ============ Metadatos públicos ============ */
    console.log("\n--- metadatos ---");

    const meta = await GET(
      new Request("https://g/api/chat", {
        headers: { "x-app-token": app.appToken },
      }),
    );
    const d = await meta.json();
    ok(meta.status === 200, "GET devuelve los metadatos");
    ok(d.name === "Test API", "con el nombre del agente");
    ok(!("appToken" in d) && !("systemPrompt" in d), "sin filtrar nada privado");
  } finally {
    await prisma.app.delete({ where: { id: app.id } }).catch(() => {});
    console.log("\nlimpieza: app de pruebas eliminada");
  }

  console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
  await prisma.$disconnect();
  process.exit(fallos === 0 ? 0 : 1);
})();
