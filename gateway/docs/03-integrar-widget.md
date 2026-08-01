# 3. Integrar el widget en tu app

[← Volver al índice](README.md)

Cómo meter el chat en cualquiera de tus aplicaciones — con o sin Next.js,
con uno o varios agentes a la vez.

---

## Cómo funciona (y por qué así)

```
Navegador del usuario          Tu app (servidor)              Gateway
┌─────────────────┐              ┌─────────────┐            ┌──────────┐
│  <AgentChat/>    │─── POST ────►│   proxy      │── + token ►│ /api/chat│
│                  │  (sin token)  │              │            │          │
└─────────────────┘              └─────────────┘            └──────────┘
```

El widget **nunca conoce el appToken**. Habla con un endpoint de tu propia
app (mismo origen), y es ahí — en el servidor — donde se añade el token.

> 🔒 Si el token estuviera en el navegador, cualquiera podría abrir las
> herramientas de desarrollo, copiarlo y gastar tu clave de IA.

Hay dos piezas siempre, en cualquier stack:

1. **El proxy** — un endpoint en tu servidor que reenvía al gateway con el
   token. Obligatorio: sin él el widget no tiene con quién hablar.
2. **El widget** — el componente/burbuja de chat que ve el usuario. Se
   instala distinto según tu stack (ver abajo).

---

## Instalación — con React/Next.js (recomendado)

```bash
npm install github:JeanCorreaBarros/WidGet_Bi-voo_Agents
```

> Se instala desde GitHub, no desde el registro de npm — no hace falta
> cuenta ni publicarlo en ningún sitio. El `dist/` ya viene compilado en el
> repo, así que instalar es casi instantáneo.

### El proxy, en una línea

Si tu backend es Next.js, no hace falta escribir ni una ruta a mano:

```ts
// app/api/agent/[...ruta]/route.ts
export { GET, POST, PUT } from "bivoo-agent-widget/server";
```

Con `AGENT_GATEWAY_URL` y `AGENT_APP_TOKEN` en tu `.env`, el chat ya
funciona. Y de regalo, el widget gana un **panel de Conexión real** — URL
del gateway, App Token, Secreto para herramientas, "Probar conexión",
sincronizar tu Swagger — sin que hayas construido ninguna pantalla.

```bash
AGENT_GATEWAY_URL=https://agente.tu-dominio.com
AGENT_APP_TOKEN=app_xxxxxxxxxxxxxxxxxxxx
```

Ese panel de Conexión queda **bloqueado por defecto**: nadie puede
reconfigurar el agente sin que tú lo permitas explícitamente, diciéndole
cómo reconoces a un administrador en tu propia app — es la única pieza que
el paquete no puede adivinar solo:

```ts
// app/api/agent/[...ruta]/route.ts
import { createAgentRoutes } from "bivoo-agent-widget/server";

export const { GET, POST, PUT } = createAgentRoutes({
  requireAdmin: async (req) => {
    const sesion = await miSesion(req); // tu propia comprobación de sesión/rol
    return sesion?.role === "ADMIN";
  },
});
```

La configuración que se guarda desde ese panel (URL, App Token, Secreto
para herramientas) vive por defecto en un archivo del propio proyecto
(`.bivoo-agent.json` — añádelo a tu `.gitignore`). Con `BIVOO_CONFIG_KEY`
(32 bytes en base64) en el entorno, se guarda cifrada. Si prefieres tu
propia base de datos en vez de un archivo, pásale tu propio almacén:

```ts
export const { GET, POST, PUT } = createAgentRoutes({
  requireAdmin: async (req) => (await miSesion(req))?.role === "ADMIN",
  almacen: {
    async leer() { return await miDb.agentConfig.findMany(); },
    async guardar(config) { await miDb.agentConfig.upsertMany(config); },
  },
});
```

### El widget

```tsx
import { AgentChat } from "bivoo-agent-widget";

export function MiApp() {
  return <AgentChat endpoint="/api/agent" accent="#6d5efc" title="Asistente" />;
}
```

El widget se **auto-configura**: pregunta al gateway qué nombre, ícono,
color y permisos tiene esta app. Si lo cambias en el panel del gateway,
cambia aquí — sin tocar código ni volver a desplegar.

#### Propiedades disponibles

| Prop | Tipo | Qué hace |
|---|---|---|
| `endpoint` | `string` | Tu proxy. Por defecto `/api/agent` |
| `title`, `subtitle`, `placeholder` | `string` | Textos de la cabecera y el input |
| `accent` | `string` (hex) | Color del agente. Se puede sobrescribir desde el panel |
| `greeting` | `string` | Primer mensaje, antes de que el usuario escriba |
| `defaultOpen` | `boolean` | Abierto al cargar la página |
| `context` | `unknown` | Estado actual de tu app — ver [Darle contexto](#darle-contexto-de-tu-app) |
| `sessionKey` | `string` | Id del usuario, para proactividad — ver [Identificar al usuario](#identificar-al-usuario) |
| `showSettings` / `onOpenSettings` | `boolean` / `() => void` | Engranaje de configuración — ver abajo |

#### El engranaje de configuración (opcional)

El widget puede mostrar un ícono de engranaje en su cabecera, pero **nunca
decide solo si mostrarlo**: no tiene forma de saber quién es administrador
en tu app. Tú calculas eso con tu propio sistema de roles/permisos:

```tsx
<AgentChat endpoint="/api/agent" showSettings={usuario.esAdmin} />
```

Con eso solo (sin `onOpenSettings`), el clic abre el **panel propio del
widget** — habla con `${endpoint}/config` y compañía, así que solo
funciona si tu proxy está montado con `createAgentRoutes()`. Es la vía de
"cero código": cero pantallas nuevas que construir.

Si prefieres tu propia interfaz (tu propio look, pasos extra de
verificación, lo que sea), dale `onOpenSettings` y el widget te cede el
control total — el panel propio ni se monta:

```tsx
<AgentChat
  endpoint="/api/agent"
  showSettings={usuario.esAdmin}
  onOpenSettings={() => setModalAbierto(true)}
/>
```

Qué hacer al pulsarlo es cosa tuya entonces: el widget solo avisa del
click.

---

## Instalación — sin build propio (`<script>`)

Para PHP, Django, Rails, .NET, WordPress o HTML a secas — sin instalar
nada:

```html
<script src="https://cdn.jsdelivr.net/gh/JeanCorreaBarros/WidGet_Bi-voo_Agents@main/dist/standalone.global.js"></script>
<script>
  BivooAgent.init({
    endpoint: "/api/agent",
    accent: "#6d5efc",
    title: "Asistente",
  });
</script>
```

Ese único archivo incluye React ya empaquetado adentro — tu página no
necesita cargar nada más. Acepta las mismas propiedades que la tabla de
arriba, en un objeto plano de JavaScript. Para quitar el widget (por
ejemplo, al cerrar sesión):

```html
<script>BivooAgent.destroy();</script>
```

El proxy sigue haciendo falta igual — aquí no hay Next.js de por medio,
así que lo escribes en tu propio lenguaje. El contrato es siempre el
mismo: reenviar a `{AGENT_GATEWAY_URL}/api/chat` con la cabecera
`x-app-token`, sin volcar la respuesta a un buffer completo antes de
devolverla (si lo haces, el chat se ve "todo de golpe" en vez de ir
apareciendo palabra por palabra).

<details>
<summary>Ejemplos de proxy en PHP, Python y Node puro</summary>

**PHP**

```php
<?php
// api/agent.php
$gateway = getenv('AGENT_GATEWAY_URL');
$token = getenv('AGENT_APP_TOKEN');

$ch = curl_init("$gateway/api/chat" . ($_SERVER['QUERY_STRING'] ? "?{$_SERVER['QUERY_STRING']}" : ''));
curl_setopt($ch, CURLOPT_HTTPHEADER, ["x-app-token: $token"]);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, file_get_contents('php://input'));
    curl_setopt($ch, CURLOPT_HTTPHEADER, ["x-app-token: $token", "Content-Type: application/json"]);
}
curl_setopt($ch, CURLOPT_RETURNTRANSFER, false); // deja salir el streaming tal cual
curl_exec($ch);
curl_close($ch);
```

**Python (Flask)**

```python
import os, requests
from flask import Flask, request, Response

app = Flask(__name__)
GATEWAY = os.environ["AGENT_GATEWAY_URL"]
TOKEN = os.environ["AGENT_APP_TOKEN"]

@app.route("/api/agent", methods=["GET", "POST"])
def agent():
    headers = {"x-app-token": TOKEN}
    if request.method == "POST":
        headers["Content-Type"] = "application/json"
        upstream = requests.post(f"{GATEWAY}/api/chat", data=request.get_data(), headers=headers, stream=True)
    else:
        upstream = requests.get(f"{GATEWAY}/api/chat?{request.query_string.decode()}", headers=headers, stream=True)
    return Response(upstream.iter_content(chunk_size=1024), status=upstream.status_code)
```

**Node.js / Next.js sin el paquete de servidor**

```ts
// app/api/agent/route.ts
export const runtime = "nodejs";

function config() {
  const gateway = process.env.AGENT_GATEWAY_URL;
  const token = process.env.AGENT_APP_TOKEN;
  return gateway && token ? { gateway, token } : null;
}

export async function GET(req: Request) {
  const cfg = config();
  if (!cfg) return new Response("Falta configurar el agente", { status: 500 });
  const url = new URL(req.url);
  const upstream = await fetch(`${cfg.gateway}/api/chat${url.search}`, {
    headers: { "x-app-token": cfg.token },
  });
  return new Response(upstream.body, { status: upstream.status, headers: upstream.headers });
}

export async function POST(req: Request) {
  const cfg = config();
  if (!cfg) return new Response("Falta configurar el agente", { status: 500 });
  const upstream = await fetch(`${cfg.gateway}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-app-token": cfg.token },
    body: await req.text(),
  });
  return new Response(upstream.body, { status: upstream.status, headers: upstream.headers });
}
```

Ruby on Rails, .NET o cualquier otro: mismo contrato, cualquier cliente
HTTP con soporte de streaming lo hace igual de bien.

</details>

---

## Varios agentes en la misma app

Es un caso real, no una rareza: una tienda online normalmente quiere **un
agente para sus clientes** (catálogo, pedidos propios, soporte) y **otro
para su equipo interno** (ventas, inventario, todo el negocio) — cada uno
con su propio App Token, su propio Secreto para herramientas y, casi
siempre, distintos permisos sobre qué puede hacer.

Eso se resuelve con **dos apps distintas en el gateway** (`/admin` → crear
app, una por agente) y **dos proxys** en tu código, cada uno montado con su
propio `agente` en `createAgentRoutes()` — la base es siempre la misma, sin
importar cómo decidas después dónde se ve cada uno:

```ts
// app/api/admin/agent/[...ruta]/route.ts — agente del panel
export const { GET, POST, PUT } = createAgentRoutes({
  agente: "admin",
  requireAdmin, // solo tu equipo puede reconfigurar ESTE agente
});

// app/api/agent/[...ruta]/route.ts — agente de la tienda
export const { GET, POST, PUT } = createAgentRoutes({
  agente: "store",
  requireAdmin, // el de tienda también puede pedir admin para configurarse,
                // aunque lo use un público distinto
});
```

Con `agente` distinto, cada `createAgentRoutes()` guarda su conexión en
columnas/entradas separadas de tu almacén (nunca se pisan entre sí), así
que puedes tener un `adminGatewayUrl`/`adminAppToken` y un
`storeGatewayUrl`/`storeAppToken` totalmente independientes — incluso
apuntando a *gateways* distintos si algún día lo necesitas.

Con eso ya puedes montar cada widget a mano, uno por layout, y listo — es
la vía más simple si solo tienes dos o tres agentes que no van a cambiar
de sitio. Para más de eso (o si quieres que alguien sin tocar código pueda
decidir dónde se ve cada uno), sigue leyendo.

### Cuándo NO montarlos a mano

Montar `<AgentChat>` en el layout de cada zona funciona bien con dos
agentes fijos. Se queda corto en cuanto aparece cualquiera de estos casos:

- Más de dos o tres agentes (uno por módulo, por ejemplo).
- Quieres poder mover un agente de ruta, o crear uno nuevo, sin desplegar
  código.
- Un mismo agente debe cubrir "toda la app **menos** una zona concreta"
  (un checkout, una pasarela de pago) — eso no se puede expresar solo
  incluyendo layouts, hace falta poder excluir.

Para esos casos, el patrón que resuelve esto es tener **una tabla** con un
acceso por agente (`slug`, a qué público va dirigido, en qué ruta se monta,
qué rutas excluye, si está encendido) y **un solo componente**, montado una
vez en el layout raíz, que en cada render pregunta "¿qué agentes hay y en
qué ruta va cada uno?" y monta el que corresponda a la ruta actual —
comparando por el prefijo más específico, igual que ya haces con las rutas
de tu framework.

```
                          ┌─────────────────────────┐
  layout raíz  ──────────►│  <TodosLosAgentes />     │  (uno solo, siempre montado)
                          └────────────┬────────────┘
                                       │ GET /api/mis-agentes
                                       │ (slug, público, ruta, endpoint — sin secretos)
                                       ▼
                     ¿la ruta actual encaja en el mountPath
                        de alguno, y no está excluida?
                         │                        │
                       sí, uno solo             no encaja ninguno
                         ▼                        ▼
                <AgentChat endpoint={ese.endpoint} />   (no se monta nada)
```

Esto es exactamente lo que se necesita cuando además quieres que **el
comportamiento** del agente dependa de para quién es y no de quién esté
logueado en ese momento: un agente "interno" recibe los permisos de la
sesión (rol, scopes) y un agente "público" nunca los recibe, aunque quien
pregunte sea tu propio administrador navegando la parte pública. Esa
decisión va con el AGENTE, no con el usuario — por eso vive en la misma
fila de configuración que su ruta.

Este patrón todavía no viene incluido en el paquete (hoy `createAgentRoutes`
sigue montando un agente fijo por instancia, como en el ejemplo de arriba);
es una capa que se construye por encima, con tu propio almacén y tu propio
componente de "quién se monta aquí". Si tu proyecto necesita algo así antes
de que llegue al paquete, el ejemplo de arriba —`agente` como string libre,
un `AlmacenConfig` propio— ya tiene todo lo necesario para construirlo.

---

## Propiedades disponibles

Todo es opcional. Solo úsalas si quieres sobrescribir lo que viene del
panel del gateway.

| Propiedad | Por defecto | Para qué |
|-----------|-------------|----------|
| `endpoint` | `/api/agent` | Ruta de tu proxy, si la pusiste en otro sitio |
| `greeting` | — | Primer mensaje del asistente |
| `placeholder` | `Escribe tu mensaje…` | Texto del campo de escritura |
| `defaultOpen` | `false` | Abrir el chat automáticamente |
| `subtitle` | `En línea` | Texto bajo el nombre |
| `context` | — | Estado actual de tu app (ver abajo) |
| `sessionKey` | — | Identificar al usuario (para proactividad) |
| `title`, `accent`, `avatarEmoji` | del panel | Sobrescribir la apariencia |
| `showSettings`, `onOpenSettings` | — | Engranaje de configuración (ver arriba) |

---

## Darle contexto de tu app

Aquí está la diferencia entre un chatbot genérico y un asistente que
**realmente sabe** dónde está.

Con `context` le pasas el estado actual de la aplicación:

```tsx
<AgentChat
  context={{
    proyecto: "Edificio Norte",
    planoActivo: "planta-3.dwg",
    usuario: { nombre: "Ana", rol: "arquitecta" },
    unidades: "metros",
  }}
/>
```

Ahora el asistente sabe en qué está trabajando el usuario. Si preguntan
"¿cuántos metros tiene esto?", sabe que "esto" es la planta 3 del Edificio
Norte, y que la respuesta va en metros.

**Es reactivo:** si cambias el objeto, el asistente lo sabe en el siguiente
mensaje.

```tsx
export default function Editor() {
  const [plano, setPlano] = useState("planta-1.dwg");

  return (
    <>
      <Lienzo plano={plano} onCambiar={setPlano} />
      <AgentChat context={{ planoActivo: plano }} />
    </>
  );
}
```

> 💡 **Manda solo lo relevante.** Todo lo que pongas en `context` se envía en
> cada mensaje y consume tokens. Un objeto pequeño y útil es mejor que volcar
> el estado entero.

---

## Identificar al usuario

`sessionKey` sirve para dirigir las recomendaciones proactivas a la persona
correcta:

```tsx
<AgentChat sessionKey={usuario.id} />
```

Sin esto, las sugerencias proactivas llegan a **todos** los chats abiertos de
esa app. Con esto, cada quien recibe las suyas.

👉 Ver **[5. Proactividad](05-proactividad.md)**

---

## Formato en las respuestas

El widget interpreta lo que el modelo escriba: **negrita**, *cursiva*,
`código`, [enlaces](url) e imágenes (`![alt](url)`) — no hace falta que tu
app haga nada, el modelo ya suele usar esta sintaxis sola cuando tiene una
URL a mano (por ejemplo, la de la foto de un producto que le devolvió una
herramienta).

Un mensaje sin ninguna de estas marcas se ve exactamente igual que siempre:
esto es una capa encima, no un cambio de comportamiento.

### Botones de sugerencia rápida

Si tu `systemPrompt` le pide al modelo que termine una respuesta con una
línea así:

```
%% Sí | No | ¿Puedo ver precios?
```

el widget la separa del texto y la muestra como botones — al pulsar uno, se
manda como si el usuario lo hubiera escrito. Útil cuando el usuario duda
entre un par de caminos y quieres dárselos ya masticados, en vez de que
tenga que escribirlos.

Reglas para que funcione bien:
- Va **al final** del mensaje, en su propia línea.
- Hasta 4 opciones, separadas por `|`.
- `%%` tiene que estar al **inicio de la línea** — así no se confunde con un
  porcentaje normal en medio de una frase ("cuesta el 20% menos").

Ejemplo de instrucción en el `systemPrompt`:

```
Cuando el usuario dude entre dos o tres opciones claras, termina tu
respuesta con una línea "%% opción uno | opción dos" para que pueda elegir
con un click. Úsalo con moderación: solo cuando de verdad ayude, no en
cada mensaje.
```

---

## Ejemplo completo

```tsx
"use client";

import { AgentChat } from "bivoo-agent-widget";
import { useSesion } from "@/hooks/useSesion";
import { useProyecto } from "@/hooks/useProyecto";

export function AsistenteDeApp() {
  const { usuario } = useSesion();
  const { proyecto, planoActivo } = useProyecto();

  // No mostrar el chat a quien no ha iniciado sesión
  if (!usuario) return null;

  return (
    <AgentChat
      endpoint="/api/agent"
      sessionKey={usuario.id}
      greeting={`Hola ${usuario.nombre}, ¿en qué te ayudo?`}
      context={{
        proyecto: proyecto.nombre,
        planoActivo,
        rol: usuario.rol,
      }}
      showSettings={usuario.esAdmin}
    />
  );
}
```

---

## Si los iconos del widget se ven raros

El widget lleva sus estilos en línea para no depender del CSS de tu app. Aun
así, si tu aplicación tiene **estilos globales por etiqueta**, pueden colarse.

El caso típico:

```css
/* En el CSS global de tu app */
button {
  padding: 12px 20px;
}
```

Con `box-sizing: border-box`, un botón del widget de 46 px se queda con
**6 px** de espacio interior — y su icono aparece como un puntito, o
desaparece del todo.

El widget ya se protege de este caso concreto (fija su propio `padding`), pero
si ves algo descolocado, revisa qué reglas globales por etiqueta (`button`,
`input`, `svg`) tiene tu aplicación. La solución limpia es acotarlas a una
clase o contenedor en vez de aplicarlas a la etiqueta suelta.

---

## Preguntas frecuentes

**¿Y si mi app no es Next.js?**
El proxy es un endpoint HTTP normal — puedes escribirlo en Express, Fastify,
PHP, Python o lo que uses (ver [Instalación sin build propio](#instalación--sin-build-propio-script)).
Solo tiene que reenviar al gateway añadiendo el header `x-app-token`.

**¿Puedo tener dos asistentes distintos en la misma app?**
Sí — es el caso de [Varios agentes en la misma app](#varios-agentes-en-la-misma-app),
arriba: dos apps en el panel, dos proxys (cada uno con su propio `agente` en
`createAgentRoutes()`) y dos widgets, cada uno montado solo donde debe verse.

**¿Necesito escribir mi propia pantalla de Conexión?**
No si usas `createAgentRoutes()` (paquete `bivoo-agent-widget/server`): el
widget trae su propio panel de Conexión y Herramientas, activable con
`showSettings`. Solo hace falta tu propia interfaz si quieres un look
distinto o pasos extra (como una segunda verificación de credenciales).

**¿Se guarda el historial?**
Todavía no. Al recargar la página, la conversación empieza de cero.

**¿Funciona en móvil?**
Sí, el widget es adaptable.

---

## Siguiente paso

👉 **[4. Herramientas](04-herramientas.md)** — que consulte datos reales
