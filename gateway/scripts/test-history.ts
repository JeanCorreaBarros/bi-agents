/**
 * Tests del historial de conversaciones (F8).
 *
 * Usa la base de datos real, pero crea su propia app de pruebas y la borra al
 * terminar, así que no toca nada tuyo.
 *
 * Lo que más importa aquí es el AISLAMIENTO: que un usuario no pueda leer ni
 * borrar la conversación de otro pasando su id.
 */

import { prisma } from "../src/lib/db";
import type { AppWithKeys } from "../src/lib/apps";
import {
  abrirConversacion,
  guardarMensaje,
  leerConversacion,
  listarConversaciones,
  borrarConversacion,
  contextoPrevio,
  limpiarCaducadas,
  borrarTodo,
  historialActivo,
} from "../src/lib/history";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const ANA = "usuario-ana";
const LUIS = "usuario-luis";

(async () => {
  // App de pruebas, aislada de las tuyas.
  const app = (await prisma.app.create({
    data: {
      slug: `_test_hist_${Date.now()}`,
      name: "Test historial",
      provider: "openai",
      model: "gpt-5-nano",
      systemPrompt: "",
      appToken: `app_test_${Date.now()}`,
      historyDays: 30,
    },
  })) as unknown as AppWithKeys;

  const apagada = { ...app, historyDays: 0 } as AppWithKeys;

  try {
    /* ============ Crear y recuperar ============ */
    console.log("\n--- crear y recuperar ---");

    ok(historialActivo(app), "el historial está activo con 30 días");
    ok(!historialActivo(apagada), "con 0 días está apagado");

    const c1 = await abrirConversacion(app, ANA, null, "¿Tienen envío a Medellín?");
    ok(!!c1, "abre una conversación nueva");

    await guardarMensaje(c1, "user", "¿Tienen envío a Medellín?");
    await guardarMensaje(c1, "assistant", "Sí, llega en 2 días.");

    const msgs = await leerConversacion(app.id, ANA, c1!);
    ok(msgs?.length === 2, "guarda pregunta y respuesta");
    ok(msgs?.[0].role === "user" && msgs?.[1].role === "assistant", "en orden");
    ok(msgs?.[1].content === "Sí, llega en 2 días.", "con el texto correcto");

    /* ============ Historial apagado ============ */
    console.log("\n--- historial apagado ---");

    ok(
      (await abrirConversacion(apagada, ANA, null, "hola")) === null,
      "con el historial apagado NO se guarda nada",
    );
    ok(
      (await abrirConversacion(app, "", null, "hola")) === null,
      "sin usuario identificado tampoco se guarda",
    );

    /* ============ Aislamiento entre usuarios ============ */
    console.log("\n--- aislamiento entre usuarios ---");

    ok(
      (await leerConversacion(app.id, LUIS, c1!)) === null,
      "Luis NO puede leer la conversación de Ana",
    );
    ok(
      (await borrarConversacion(app.id, LUIS, c1!)) === false,
      "Luis NO puede borrar la conversación de Ana",
    );
    ok(
      (await leerConversacion(app.id, ANA, c1!))?.length === 2,
      "y la de Ana sigue intacta tras el intento",
    );

    // Si Luis pasa el id de Ana al escribir, se le abre una nueva, no la suya
    const cLuis = await abrirConversacion(app, LUIS, c1!, "hola");
    ok(cLuis !== c1, "pasar un id ajeno NO da acceso: se abre una nueva");

    const deOtraApp = await prisma.app.create({
      data: {
        slug: `_test_otra_${Date.now()}`,
        name: "Otra",
        provider: "openai",
        model: "gpt-5-nano",
        systemPrompt: "",
        appToken: `app_otra_${Date.now()}`,
      },
    });
    ok(
      (await leerConversacion(deOtraApp.id, ANA, c1!)) === null,
      "otra app NO ve las conversaciones de esta",
    );
    await prisma.app.delete({ where: { id: deOtraApp.id } });

    /* ============ Lista de conversaciones ============ */
    console.log("\n--- lista ---");

    const c2 = await abrirConversacion(app, ANA, null, "Quiero devolver un pedido");
    await guardarMensaje(c2, "user", "Quiero devolver un pedido");

    const lista = await listarConversaciones(app.id, ANA);
    ok(lista.length === 2, "Ana ve sus dos conversaciones");
    ok(lista[0].id === c2, "la más reciente va primero");
    ok(lista[0].title === "Quiero devolver un pedido", "el título es su primera frase");
    ok(lista.find((c) => c.id === c1)?.mensajes === 2, "cuenta los mensajes");
    ok(
      (await listarConversaciones(app.id, LUIS)).every((c) => c.id !== c1),
      "Luis no ve las de Ana en su lista",
    );

    // Título largo: se recorta, no se guarda un párrafo entero
    const cLargo = await abrirConversacion(app, ANA, null, "a".repeat(200));
    const tit = (await listarConversaciones(app.id, ANA))
      .find((c) => c.id === cLargo)!.title;
    ok(tit.length <= 61 && tit.endsWith("…"), "los títulos largos se recortan");

    /* ============ Contexto para el modelo ============ */
    console.log("\n--- contexto para el modelo ---");

    const ctx = await contextoPrevio(c1);
    ok(ctx.length === 2 && ctx[0].role === "user", "recupera el hilo en orden");

    // 30 mensajes: solo deben volver los últimos 20, y en orden
    const cLargoHilo = await abrirConversacion(app, ANA, null, "hilo largo");
    for (let i = 1; i <= 30; i++) {
      await guardarMensaje(cLargoHilo, i % 2 ? "user" : "assistant", `msg ${i}`);
    }
    const ctxLargo = await contextoPrevio(cLargoHilo);
    ok(ctxLargo.length === 20, "no manda al modelo más de 20 mensajes");
    ok(ctxLargo[19].content === "msg 30", "conserva los MÁS RECIENTES");
    ok(ctxLargo[0].content === "msg 11", "y los devuelve en orden cronológico");
    ok((await contextoPrevio(null)).length === 0, "sin conversación, sin contexto");

    /* ============ Borrado por el usuario ============ */
    console.log("\n--- borrado ---");

    ok(await borrarConversacion(app.id, ANA, c2!), "Ana borra su conversación");
    ok(
      (await leerConversacion(app.id, ANA, c2!)) === null,
      "y deja de existir",
    );
    ok(
      (await prisma.message.count({ where: { conversationId: c2! } })) === 0,
      "sus mensajes se borran también (sin huérfanos)",
    );

    /* ============ Retención ============ */
    console.log("\n--- retención ---");

    const vieja = await prisma.conversation.create({
      data: { appId: app.id, userKey: ANA, title: "antigua" },
    });
    await prisma.conversation.update({
      where: { id: vieja.id },
      data: { updatedAt: new Date(Date.now() - 40 * 86_400_000) }, // 40 días
    });

    const borradas = await limpiarCaducadas(app);
    ok(borradas === 1, "borra lo que pasó de los 30 días");
    ok(
      (await prisma.conversation.findUnique({ where: { id: vieja.id } })) === null,
      "la antigua ya no está",
    );
    ok(
      !!(await prisma.conversation.findUnique({ where: { id: c1! } })),
      "y las recientes se conservan",
    );
    ok(
      (await limpiarCaducadas({ id: app.id, historyDays: 0 })) === 0,
      "con retención apagada no borra por su cuenta",
    );

    /* ============ Borrado total ============ */
    console.log("\n--- borrado total ---");

    const total = await borrarTodo(app.id);
    ok(total > 0, `el admin borra todo el historial (${total} conversaciones)`);
    ok(
      (await prisma.conversation.count({ where: { appId: app.id } })) === 0,
      "no queda ninguna",
    );
    ok(
      (await prisma.message.count({
        where: { conversation: { appId: app.id } },
      })) === 0,
      "ni un mensaje suelto",
    );
    /* ============ La API HTTP, que es donde vive el control de acceso ====== */
    console.log("\n--- endpoints ---");

    const { GET, DELETE } = await import("../src/app/api/chat/route");
    const pedir = (query: string, user: string, metodo = "GET") =>
      new Request(`https://g/api/chat${query}`, {
        method: metodo,
        headers: { "x-app-token": app.appToken, "x-user-key": user },
      });

    // Se rehace algo de historial, que el borrado total lo dejó vacío.
    const cApi = await abrirConversacion(app, ANA, null, "pregunta por API");
    await guardarMensaje(cApi, "user", "pregunta por API");
    await guardarMensaje(cApi, "assistant", "respuesta");

    const rLista = await GET(pedir("?conversations=1", ANA));
    const dLista = await rLista.json();
    ok(rLista.status === 200 && dLista.conversaciones.length === 1, "GET lista las conversaciones del usuario");

    const rOtro = await GET(pedir("?conversations=1", LUIS));
    ok((await rOtro.json()).conversaciones.length === 0, "otro usuario recibe su propia lista, vacía");

    const rLeer = await GET(pedir(`?conversation=${cApi}`, ANA));
    ok((await rLeer.json()).mensajes.length === 2, "GET devuelve los mensajes al dueño");

    const rAjena = await GET(pedir(`?conversation=${cApi}`, LUIS));
    ok(rAjena.status === 404, "a otro usuario le responde 404, no se la enseña");

    const rSinUser = await GET(
      new Request("https://g/api/chat?conversations=1", {
        headers: { "x-app-token": app.appToken },
      }),
    );
    ok(rSinUser.status === 400, "sin x-user-key no se sirve historial");

    const rBorrarAjena = await DELETE(pedir(`?conversation=${cApi}`, LUIS, "DELETE"));
    ok((await rBorrarAjena.json()).ok === false, "DELETE de otro usuario no borra nada");
    ok(
      (await leerConversacion(app.id, ANA, cApi!))?.length === 2,
      "y la conversación sigue ahí",
    );

    const rBorrar = await DELETE(pedir(`?conversation=${cApi}`, ANA, "DELETE"));
    ok((await rBorrar.json()).ok === true, "el dueño sí puede borrarla");

    // Con el historial apagado, los endpoints lo dicen claramente
    await prisma.app.update({ where: { id: app.id }, data: { historyDays: 0 } });
    const rApagado = await GET(pedir("?conversations=1", ANA));
    ok(rApagado.status === 409, "con el historial apagado responde 409");
    await prisma.app.update({ where: { id: app.id }, data: { historyDays: 30 } });
  } finally {
    // La app de pruebas se lleva por delante sus conversaciones (cascade).
    await prisma.app.delete({ where: { id: app.id } }).catch(() => {});
    console.log("\nlimpieza: app de pruebas eliminada");
  }

  console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
  await prisma.$disconnect();
  process.exit(fallos === 0 ? 0 : 1);
})();
