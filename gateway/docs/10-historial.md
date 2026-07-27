# 10 · Historial de conversaciones

Cada usuario recupera lo que habló antes: abre el chat, pulsa el icono del
reloj y ahí están sus conversaciones anteriores. Al escribir, el agente
**recuerda el hilo** aunque hayan pasado días.

---

## Lo primero: quién es el usuario

Esta es la parte importante y donde se cometen los errores.

El gateway necesita saber **quién** está hablando. Eso lo dice el **servidor de
tu app** en la cabecera `x-user-key`, igual que ya hace con `x-app-token`.

> ⚠️ **Nunca dejes que el navegador ponga el `x-user-key`.** Si el widget
> mandara el id del usuario, cualquiera podría abrir las herramientas del
> navegador, cambiarlo, y leer las conversaciones de otra persona.

### Tu proxy, con historial

Si ya integraste el widget siguiendo la [guía 3](03-integrar-widget.md), solo
tienes que **añadir dos líneas**:

```ts
// app/api/agent/route.ts (en TU aplicación)
import { auth } from "@/lib/auth"; // tu sistema de sesión, el que uses

export async function POST(req: Request) {
  const session = await auth();               // ← quién es
  const body = await req.text();

  const res = await fetch("https://gateway.tudominio.com/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-app-token": process.env.AGENT_TOKEN!,
      "x-user-key": session.user.id,          // ← se lo dices al gateway
    },
    body,
  });

  // El gateway devuelve en qué conversación quedó: hay que reenviarlo.
  return new Response(res.body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "x-conversation-id": res.headers.get("x-conversation-id") ?? "",
    },
  });
}
```

Haz lo mismo en el `GET` y añade un `DELETE`, que son los que sirven la lista
y el borrado. Tienes un ejemplo completo y funcionando en
`src/app/api/agent-demo/route.ts`.

### Visitantes sin cuenta

¿Y si tu tienda permite comprar sin registrarse?

Pon como `x-user-key` cualquier identificador estable que ya tengas: el id de
carrito, una cookie propia, lo que uses para reconocer al visitante. Mientras
sea difícil de adivinar y lo ponga tu servidor, funciona igual.

Si no mandas `x-user-key`, **no se guarda nada**. El chat sigue funcionando
exactamente como antes.

---

## Qué se guarda y por cuánto tiempo

En el panel, tarjeta **Historial**:

- **Guardar historial** — se puede apagar del todo por agente.
- **Días que se conserva** — 30 por defecto. Pasado el plazo, se borra solo.
  Se cuenta desde el **último mensaje**, no desde que empezó la conversación.

El borrado automático ocurre solo, sin cron ni proceso aparte: se aprovecha
cada conversación nueva para limpiar lo caducado.

### Lo que ve el administrador

Solo **cifras**: cuántos usuarios, cuántas conversaciones, cuántos mensajes.

El contenido **no se muestra en el panel** y **no aparece en los logs**. El
panel es para administrar el agente, no para leer lo que hablan tus clientes.
Si algún día quieres eso, que sea una decisión consciente y no algo que ya
estaba ahí sin que te dieras cuenta.

También hay un botón para **borrar todo el historial** de un agente.

---

## Lo que ve el usuario

En la cabecera del chat aparece un icono de reloj:

- **Lista de sus conversaciones**, la más reciente arriba, con el título
  (su primera frase) y la fecha
- **+ Nueva conversación** — empieza de cero sin borrar lo anterior
- **Papelera** en cada una — el usuario borra la suya cuando quiera

La conversación abierta se recuerda en su navegador, así que si recarga la
página sigue donde estaba.

---

## Cómo afecta al costo

Al continuar una conversación, el gateway le pasa al modelo **los últimos 20
mensajes** como contexto.

Esos mensajes son tokens que se pagan **en cada respuesta**. El límite de 20
no es arbitrario: una conversación de 200 mensajes saldría carísima y además
la mayoría de modelos se pierden con tanto texto.

Si quieres abaratar, anima a empezar conversaciones nuevas por tema en vez de
un hilo infinito.

---

## Aislamiento entre usuarios

Toda consulta comprueba que la conversación **sea de quien la pide**:

| Intento | Qué pasa |
|---|---|
| Leer la conversación de otro | `404`, igual que si no existiera |
| Borrar la de otro | No borra nada |
| Escribir pasando el id de otro | Se abre una conversación nueva, no se toca la ajena |
| Otra app pidiendo las de esta | No las ve |

Fíjate en el primero: se responde **404 y no 403**, para no confirmar siquiera
que esa conversación existe en otra cuenta.

Hay tests específicos de cada uno de estos casos en `npm run test:history`.

---

## Endpoints

Todos necesitan `x-app-token` y `x-user-key`.

| Petición | Qué hace |
|---|---|
| `GET /api/chat?conversations=1` | Lista las conversaciones de ese usuario |
| `GET /api/chat?conversation=<id>` | Mensajes de esa conversación |
| `DELETE /api/chat?conversation=<id>` | La borra |
| `POST /api/chat` con `conversationId` | Continúa esa conversación |

El `POST` devuelve la cabecera **`x-conversation-id`** con la conversación en
la que quedó — nueva o continuada. **Tu proxy tiene que reenviarla**, si no el
widget abrirá una conversación nueva en cada mensaje.

Si el historial está apagado para ese agente, los endpoints responden `409`.
