# Widget `<AgentChat>` (F3)

Chat embebible para meter en cualquiera de tus apps Next.js. El usuario final
solo ve un botón flotante de chat; **el appToken nunca llega al navegador**
(lo inyecta el servidor de la app anfitriona).

## Cómo funciona

```
Navegador del usuario                Tu app (host)                 Gateway
┌──────────────────┐   POST /api/agent   ┌──────────────┐  +x-app-token  ┌────────┐
│  <AgentChat/>     │ ─────────────────▶ │ proxy (server)│ ─────────────▶ │/api/chat│
└──────────────────┘   (sin token)       └──────────────┘   (con token)   └────────┘
```

## Integración en una app host (3 pasos)

1. **Copia dos archivos** a tu app:
   - `AgentChat.tsx` → p. ej. `components/AgentChat.tsx`
   - `agent-proxy.example.ts` → `app/api/agent/route.ts`

2. **Configura el entorno** de la app host (`.env`):
   ```
   AGENT_GATEWAY_URL=http://localhost:3000        # o tu gateway en producción
   AGENT_APP_TOKEN=app_...                          # el token de ESTA app (panel admin)
   ```
   El `AGENT_APP_TOKEN` lo copias del panel admin del gateway (`/admin`), en la
   tarjeta de la app → "appToken".

3. **Renderiza el widget** donde quieras (p. ej. en el layout):
   ```tsx
   import { AgentChat } from "@/components/AgentChat";

   export default function Layout({ children }) {
     return (
       <>
         {children}
         <AgentChat title="Asistente" accent="#22c55e" />
       </>
     );
   }
   ```

Listo: aparece el botón flotante de chat, hablando con el agente de esa app
(su proveedor, su prompt, su key) — sin exponer nada de configuración.

## Props de `<AgentChat>`

| Prop         | Defecto        | Qué hace                                        |
|--------------|----------------|-------------------------------------------------|
| `endpoint`   | `/api/agent`   | Ruta del proxy en tu app host                   |
| `title`      | `Asistente`    | Título del panel                                |
| `placeholder`| `Escribe tu…`  | Placeholder del input                           |
| `accent`     | `#6ea8fe`      | Color de acento                                 |
| `greeting`   | —              | Primer mensaje del asistente                    |
| `defaultOpen`| `false`        | Empezar abierto                                 |

## Demo local

Dentro del gateway hay un demo en `/demo` que usa este mismo componente contra
un proxy interno (`/api/agent-demo`). Sirve para ver el widget funcionando sin
montar otra app.
