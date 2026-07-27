# 3. Integrar el widget en tu app

[← Volver al índice](README.md)

Cómo meter el chat en cualquiera de tus aplicaciones Next.js.

---

## Cómo funciona (y por qué así)

```
Navegador del usuario          Tu app (servidor)              Gateway
┌─────────────────┐              ┌─────────────┐            ┌──────────┐
│  <AgentChat/>    │─── POST ────►│   proxy      │── + token ►│ /api/chat│
│                  │  (sin token)  │              │            │          │
└─────────────────┘              └─────────────┘            └──────────┘
```

El widget **nunca conoce el appToken**. Habla con un endpoint de tu propia app
(mismo origen), y es ahí — en el servidor — donde se añade el token.

> 🔒 Si el token estuviera en el navegador, cualquiera podría abrir las
> herramientas de desarrollo, copiarlo y gastar tu clave de IA.

---

## Integración en 3 pasos

### Paso 1 — Copia dos archivos

Desde `gateway/widget/` a tu aplicación:

| Origen | Destino en tu app |
|--------|-------------------|
| `AgentChat.tsx` | `components/AgentChat.tsx` |
| `agent-proxy.example.ts` | `app/api/agent/route.ts` |

El widget no tiene dependencias externas: todos sus estilos e íconos van
dentro. No hace falta instalar nada.

### Paso 2 — Configura el entorno

En el `.env` de **tu aplicación** (no el del gateway):

```bash
AGENT_GATEWAY_URL=http://localhost:3000
AGENT_APP_TOKEN=app_xxxxxxxxxxxxxxxxxxxx
```

- **`AGENT_GATEWAY_URL`** — dónde vive el gateway
- **`AGENT_APP_TOKEN`** — el token de esta app; lo copias del panel:
  `/admin` → despliega la app → **Desarrollo** → *appToken*

### Paso 3 — Renderiza el widget

En tu layout (para que salga en toda la app):

```tsx
import { AgentChat } from "@/components/AgentChat";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <AgentChat />
    </>
  );
}
```

Eso es todo: aparece el botón flotante abajo a la derecha.

> El widget se **auto-configura**: pregunta al gateway qué nombre, ícono, color
> y permisos tiene esta app. Si lo cambias en el panel, cambia aquí — sin
> tocar código ni volver a desplegar.

---

## Propiedades disponibles

Todo es opcional. Solo úsalas si quieres sobrescribir lo que viene del panel.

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

## Ejemplo completo

```tsx
"use client";

import { AgentChat } from "@/components/AgentChat";
import { useSesion } from "@/hooks/useSesion";
import { useProyecto } from "@/hooks/useProyecto";

export function AsistenteDeApp() {
  const { usuario } = useSesion();
  const { proyecto, planoActivo } = useProyecto();

  // No mostrar el chat a quien no ha iniciado sesión
  if (!usuario) return null;

  return (
    <AgentChat
      sessionKey={usuario.id}
      greeting={`Hola ${usuario.nombre}, ¿en qué te ayudo?`}
      context={{
        proyecto: proyecto.nombre,
        planoActivo,
        rol: usuario.rol,
      }}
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
El proxy es un endpoint HTTP normal — puedes escribirlo en Express, Fastify o
lo que uses. Solo tiene que reenviar al gateway añadiendo el header
`x-app-token`. El componente en sí es React estándar.

**¿Puedo tener dos asistentes distintos en la misma app?**
Sí: crea dos apps en el panel, dos proxys (`/api/agent-ventas`,
`/api/agent-soporte`) y dos widgets apuntando a cada uno.

**¿Se guarda el historial?**
Todavía no. Al recargar la página, la conversación empieza de cero.

**¿Funciona en móvil?**
Sí, el widget es adaptable.

---

## Siguiente paso

👉 **[4. Herramientas](04-herramientas.md)** — que consulte datos reales
