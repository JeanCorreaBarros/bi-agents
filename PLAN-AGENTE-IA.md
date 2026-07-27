# Plan de construcción — Agente IA multi-app (Gateway agnóstico)

> **Objetivo:** un microservicio central ("gateway") que sirve un agente de chat embebible en cualquiera de tus aplicaciones. Cada app tiene su propia personalidad, contexto y herramientas. Provider-agnóstico (OpenAI **o** Claude según la app). Capaz de detectar eventos de la app y hacer recomendaciones proactivas.
>
> **Estrategia elegida:** UI agnóstica (assistant-ui / Vercel AI SDK) + gateway propio. Máximo control, sin lock-in a un solo proveedor.
>
> Fecha de creación: 2026-07-25

---

## 1. Principios de diseño (no negociables)

1. **Las API keys viven SOLO en el servidor.** El widget nunca ve una key de OpenAI/Claude. El widget habla con TU gateway; el gateway habla con los proveedores.
2. **Multi-tenant desde el diseño.** Todo se resuelve por `appId`: proveedor, modelo, prompt, herramientas, contexto, tema visual.
3. **Provider-agnóstico vía una sola interfaz.** Cambiar OpenAI ↔ Claude = cambiar un campo de config, no reescribir código.
4. **El agente no memoriza todo en el prompt.** Usa *herramientas* para consultar la app cuando lo necesita (contexto bajo demanda). Esto es lo que lo hace "superdinámico".
5. **Proactividad controlada.** Filtrar eventos con reglas baratas ANTES de gastar un LLM. Cooldown y deduplicación para no spamear al usuario.
6. **Cada app se agrega sin tocar el core.** Alta de app = registro en BD + (opcional) su servidor MCP. Cero deploys del gateway.

---

## 2. Arquitectura general

```
┌──────────────┐        ┌───────────────────────────────────────┐        ┌────────────┐
│  App A         │◄──────►│              AGENT GATEWAY             │◄──────►│  OpenAI    │
│ (planimetría)  │  SSE/  │                                       │  SDK   │  Anthropic │
├──────────────┤  WS +  │  ┌──────────────┐  ┌────────────────┐  │        │  (Claude)  │
│  App B         │◄──────►│  │ Registro apps │  │ Abstracción     │  │        └────────────┘
│ (e-commerce)   │  HTTP  │  │ (config/BD)   │  │ de proveedor    │  │
├──────────────┤        │  └──────────────┘  │ (Vercel AI SDK) │  │
│  App C ...     │◄──────►│  ┌──────────────┐  └────────────────┘  │
└──────────────┘        │  │ Inyección de  │  ┌────────────────┐  │
   widget / SDK          │  │ contexto+tools│  │ Motor de        │  │
                         │  └──────────────┘  │ eventos/triggers │  │
                         │                    └────────────────┘  │
                         └───────────────────────────────────────┘
                                        │
                                   ┌────────┐
                                   │Postgres│  (apps, sesiones, mensajes, eventos, uso/costos)
                                   └────────┘
```

**Tres canales entre app y gateway:**
- **HTTP (request/response + streaming)** → conversación normal del chat.
- **SSE o WebSocket** → el gateway *empuja* mensajes proactivos al chat abierto.
- **Webhook de eventos** → la app avisa al gateway "pasó X" para evaluar proactividad.

---

## 3. Stack recomendado

| Capa | Elección | Por qué |
|------|----------|---------|
| Gateway/API | **Next.js (App Router) standalone** o Fastify | Ya dominas Next.js + Prisma; deploy fácil con Easypanel + Dockerfile |
| Abstracción de proveedor | **Vercel AI SDK** (`ai`, `@ai-sdk/openai`, `@ai-sdk/anthropic`) | Ya unifica OpenAI/Claude: streaming, tool calling, misma interfaz. Ahorra la mitad del trabajo del punto 3 |
| Base de datos | **PostgreSQL + Prisma** | Mismo stack que tus otros proyectos; `db:push` (sin migraciones) |
| UI del chat | **assistant-ui** (React) para tus apps React + **embed por iframe/script** para apps arbitrarias | Agnóstico de proveedor, se integra con AI SDK |
| Realtime | **SSE** (server→cliente) para push; webhook HTTP para ingesta de eventos | Más simple que WS y suficiente para push de mensajes |
| Tools dinámicas | **MCP (Model Context Protocol)** por app (fase avanzada) | Claude lo soporta nativo; OpenAI también. "Superdinámico" real |
| Auth entre app y gateway | **Tokens por app** (server-to-server) + JWT corto para el widget | Aísla tenants, evita abuso |
| Deploy | **Docker + Easypanel** | Igual que tus proyectos actuales |

> **Decisión clave:** usar Vercel AI SDK como capa de proveedor te evita escribir y mantener tu propio wrapper de OpenAI/Claude. Sigue siendo TU gateway; el SDK solo normaliza las llamadas.

---

## 4. Modelo de datos (borrador Prisma)

```prisma
model App {
  id            String   @id @default(cuid())
  slug          String   @unique          // "planimetria", "ecommerce"
  name          String
  provider      String                     // "openai" | "anthropic"
  model         String                     // "gpt-...", "claude-..."
  systemPrompt  String   @db.Text
  temperature   Float    @default(0.7)
  proactive     Boolean  @default(false)
  contextUrl    String?                    // endpoint de la app para contexto
  theme         Json?                      // colores/branding del widget
  active        Boolean  @default(true)
  apiKeys       AppApiKey[]
  tools         AppTool[]
  sessions      Session[]
  events        AppEvent[]
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

model AppApiKey {
  id        String @id @default(cuid())
  appId     String
  app       App    @relation(fields: [appId], references: [id])
  provider  String                        // "openai" | "anthropic"
  keyCipher String                        // CIFRADA en reposo, nunca en claro
  createdAt DateTime @default(now())
}

model AppTool {
  id        String @id @default(cuid())
  appId     String
  app       App    @relation(fields: [appId], references: [id])
  name      String                        // "consultar_plano"
  schema    Json                          // JSON schema de parámetros
  endpoint  String                        // REST que el gateway llama
  createdAt DateTime @default(now())
}

model Session {
  id        String    @id @default(cuid())
  appId     String
  app       App       @relation(fields: [appId], references: [id])
  userRef   String?                       // id de usuario en la app (opcional)
  context   Json?                         // estado que la app envió al abrir
  messages  Message[]
  createdAt DateTime  @default(now())
}

model Message {
  id        String   @id @default(cuid())
  sessionId String
  session   Session  @relation(fields: [sessionId], references: [id])
  role      String                        // "user" | "assistant" | "system" | "tool"
  content   String   @db.Text
  proactive Boolean  @default(false)      // marca si fue una sugerencia no solicitada
  tokensIn  Int?
  tokensOut Int?
  createdAt DateTime @default(now())
}

model AppEvent {
  id        String   @id @default(cuid())
  appId     String
  app       App      @relation(fields: [appId], references: [id])
  type      String                        // "muro_cruza_tuberia", "carrito_abandonado"
  payload   Json
  handled   Boolean  @default(false)
  createdAt DateTime @default(now())
}
```

---

## 5. Fases de construcción

Cada fase es **desplegable y verificable** por sí sola. No se pasa a la siguiente sin cumplir los criterios de aceptación.

---

### F0 — Fundaciones y "hola mundo" agnóstico
**Objetivo:** un gateway que responde chat usando OpenAI *o* Claude cambiando un campo.

**Tareas**
- [ ] Crear repo `agente-ia-gateway` (Next.js + TypeScript + Prisma).
- [ ] Configurar Postgres + Prisma (`db:push`, sin migraciones).
- [ ] Instalar Vercel AI SDK (`ai`, `@ai-sdk/openai`, `@ai-sdk/anthropic`).
- [ ] Endpoint `POST /api/chat` que recibe `{ messages, appId }`, resuelve config (por ahora hardcodeada) y responde en **streaming**.
- [ ] Función `getProvider(app)` que devuelve el modelo del SDK según `app.provider`.
- [ ] Variables de entorno para las keys (aún globales, no por app todavía).
- [ ] Dockerfile + deploy de prueba en Easypanel.

**Criterio de aceptación**
- Con `provider="openai"` responde con GPT; cambiando a `provider="anthropic"` responde con Claude, **sin tocar más código**.
- El stream se ve token a token desde un cliente simple (curl o página de prueba).

**Riesgos:** diferencias de formato de tool-calling entre proveedores → mitigado por el AI SDK.

---

### F1 — Multi-tenant + registro de apps
**Objetivo:** que la config venga de la BD y las keys sean por app y cifradas.

**Tareas**
- [ ] Modelos Prisma `App`, `AppApiKey` (ver §4).
- [ ] Resolver config por `appId`/`slug` desde BD en cada request.
- [ ] **Cifrado de keys en reposo** (AES con clave en env; nunca guardar en claro).
- [ ] Auth server-to-server: cada app tiene un `appToken` para llamar al gateway.
- [ ] Mini panel admin (o seed) para dar de alta apps y pegar sus keys.
- [ ] `systemPrompt`, `model`, `temperature` por app aplicados en `/api/chat`.

**Criterio de aceptación**
- Dos apps distintas (una OpenAI, otra Claude) responden con personalidades distintas usando cada una su propia key, resueltas desde BD.
- Una request sin `appToken` válido es rechazada.

**Riesgos:** fuga de keys → nunca loggear la key, nunca enviarla al frontend, cifrar en reposo.

---

### F2 — Contexto e herramientas por app ("que sepa de la app")
**Objetivo:** el agente conoce el estado de la app y puede consultarla.

**Tareas**
- [ ] Al abrir sesión, la app envía `context` (proyecto activo, usuario, etc.) → se guarda en `Session.context` y se inyecta al prompt.
- [ ] Modelo `AppTool`: herramientas REST por app (nombre, JSON schema, endpoint).
- [ ] Implementar **tool calling**: el gateway expone las tools de la app al LLM; cuando el modelo llama una tool, el gateway hace fetch al `endpoint` de la app y devuelve el resultado al modelo.
- [ ] Ejemplo real: en planimetría, tool `consultar_plano(id)` que el gateway resuelve contra la API de esa app.

**Criterio de aceptación**
- Preguntar "¿qué área tiene el plano actual?" hace que el agente llame la tool, obtenga el dato real y responda con él.
- El contexto de sesión cambia la respuesta (misma pregunta, distinto proyecto → distinta respuesta).

**Riesgos:** herramientas mal descritas → el modelo no las usa. Escribir buenos `description` + schemas.

---

### F3 — Widget embebible
**Objetivo:** meter el chat en cualquier app con pocas líneas.

**Tareas**
- [ ] **Opción A (apps React tuyas):** componente `<AgentChat appId="..." token="..." context={...} />` sobre assistant-ui.
- [ ] **Opción B (apps arbitrarias):** embed por `<script>` que inyecta un iframe → funciona en cualquier stack (incluso no-React).
- [ ] Theming por app (colores/branding desde `App.theme`).
- [ ] Emisión de `context` desde la app al widget al inicializar.
- [ ] Manejo de sesión (crear/continuar) y token corto (JWT) para el widget.

**Criterio de aceptación**
- El mismo widget, con distinto `appId`, se ve y se comporta distinto en dos apps.
- Funciona embebido por iframe en una página HTML plana.

**Riesgos:** CORS y aislamiento → configurar orígenes permitidos por app; iframe con sandbox.

---

### F4 — Proactividad (recomendaciones sin que pregunten)
**Objetivo:** la app avisa de eventos y el agente sugiere solo cuando amerita.

**Tareas**
- [ ] Endpoint `POST /api/events` (webhook): la app manda `{ appId, type, payload }` → se guarda en `AppEvent`.
- [ ] **Motor de triggers en 2 niveles:**
  1. **Reglas** (baratas): tabla/config de "si `type` = X y condición → candidato a sugerencia".
  2. **Evaluación LLM** (solo para candidatos): "¿esto amerita avisar? Si sí, redacta el mensaje."
- [ ] **Cooldown + deduplicación**: no repetir la misma sugerencia; límite por sesión/tiempo.
- [ ] Canal **SSE**: el widget mantiene conexión; el gateway *empuja* el mensaje proactivo (marcado `proactive=true`).
- [ ] UI: la sugerencia aparece en el chat de forma distinta (badge "Sugerencia").

**Criterio de aceptación**
- En planimetría, al emitir el evento "muro cruza tubería", el usuario recibe en el chat una recomendación **sin haber preguntado**, en segundos.
- Emitir 10 eventos iguales seguidos NO genera 10 mensajes (dedup/cooldown funciona).
- Con `App.proactive=false`, no llega ninguna sugerencia (activable por app).

**Riesgos:** spam / costo → reglas primero, cooldown estricto, presupuesto de sugerencias por sesión.

---

### F5 — MCP dinámico (superdinámico real) ✅ HECHA
**Objetivo:** agregar capacidades a una app sin tocar el gateway.

**Tareas**
- [x] Cada app puede registrar un **servidor MCP** (URL + auth) — modelo
      `AppMcpServer`, cabecera de auth cifrada con la misma AES-256-GCM de las
      keys, alta desde la tarjeta *Servidores MCP* del panel.
- [x] El gateway descubre las tools del MCP en runtime y las ofrece al modelo
      (`src/lib/mcp.ts`), mezcladas con las REST en `/api/chat`.
- [x] Botón **Probar** en el panel: conecta, lista lo que expone y cierra, para
      ver qué recibirá el agente antes de dejarlo conectado.
- [x] Servidores conectables/desconectables sin borrarlos, también desde el
      lienzo del flujo (grupo **MCP**).
- [x] Servidor MCP de mentira en `/api/mock/mcp` para probar sin montar uno.
- [x] Documentación: `docs/08-mcp.md`, visible en el panel.
- [x] Tests: `npm run test:mcp` (16 comprobaciones contra servidores HTTP
      reales, en modo JSON y SSE).
- [ ] Migrar las tools REST de F2 al patrón MCP donde convenga — **no se hace
      a propósito**: conviven las dos y cada una tiene su sitio (ver más abajo).

**Decisión de implementación:** se escribió un cliente MCP propio
(`src/lib/mcp-client.ts`, transporte Streamable HTTP) en vez de usar
`@ai-sdk/mcp`, porque ese paquete exige el AI SDK v6 (provider-utils 4.x) y el
gateway está sobre el v5, que es el que está probado en chat, herramientas y
proactividad. Subir el SDK entero por esto habría arriesgado lo que ya
funciona. El cliente expone las tools con `dynamicTool` + `jsonSchema`, igual
que las REST.

**Criterio de aceptación** — cumplido: añadir una herramienta al servidor MCP
de una app hace que el agente la use en la siguiente conversación, sin tocar el
panel ni redesplegar el gateway.

**Riesgos:** latencia por descubrimiento. Mitigado con límite de 8 s por
servidor, conexiones en paralelo y aislamiento de fallos (un servidor caído no
corta el chat). Pendiente si llega a molestar: cachear el catálogo por app.

---

### F6 — Endurecimiento, costos y observabilidad ✅ HECHA
**Objetivo:** listo para producción y para no llevarte una sorpresa en la factura.

**Tareas**
- [x] **Control de costos por app**: `UsageLog` por mensaje y contador con
      estimación en dólares en la cabecera del panel.
- [x] **Rate limiting** por app (`src/lib/ratelimit.ts`), con cupo más amplio
      para eventos que para chat.
- [x] **Moderación / filtros** de entrada y salida (`src/lib/moderation.ts`):
      longitud máxima, lista de términos propia (por palabra entera, no por
      subcadena) y API de moderación de OpenAI, que es gratuita y sirve aunque
      el agente hable con Claude.
- [x] Logs estructurados y trazas (`src/lib/log.ts`): una línea JSON por
      evento, con `traza` para seguir una petición. El logger **recorta** los
      campos sensibles aunque alguien los pase por error.
- [x] Tests: `npm test` — 3 suites, 100+ comprobaciones, sin red ni claves.
- [x] Manejo de errores del proveedor (`src/lib/provider-errors.ts`):
      clasificación de fallos, mensaje entendible para el usuario final (nunca
      el error crudo) y **respaldo OpenAI↔Claude** configurable por app.

**Decisiones que conviene recordar**

1. *El respaldo solo entra si no se ha emitido nada.* Cambiar de proveedor a
   media frase produciría una respuesta con dos mitades incoherentes; se
   prefiere conservar lo escrito y añadir un aviso.
2. *El respaldo no entra ante errores de configuración* (401, 404, 400): el
   otro proveedor fallaría igual y solo retrasaría el diagnóstico.
3. *Moderar la salida obliga a retenerla.* Con filtros de salida activos la
   respuesta se muestra de golpe en vez de escribirse poco a poco — no se
   puede quitar algo que ya salió por el cable. Está documentado en el panel.
4. *La lista de términos busca palabras enteras.* Con subcadenas, bloquear
   `ano` habría bloqueado `planos` y roto la app de planimetría. Hay un test
   específico para eso.

**Criterio de aceptación** — cumplido: el panel muestra uso y gasto estimado
por app, y un pico de tráfico se corta con el límite por app antes de disparar
el costo.

---

### F7 — Documentación ✅ HECHA

**Objetivo:** que cualquiera (tú dentro de seis meses, o alguien nuevo) entienda
qué hace cada cosa, para qué sirve y cómo usarla — con ejemplos reales.

**Entregado**
- [x] `gateway/docs/` — 8 guías en español:
  - `README.md` — visión general, conceptos clave, ruta rápida
  - `01-instalacion.md` — requisitos, .env, primeros pasos
  - `02-panel-admin.md` — **cada opción del panel explicada con ejemplos**
  - `03-integrar-widget.md` — integración en 3 pasos, props, contexto
  - `04-herramientas.md` — tool calling con ejemplo completo
  - `05-proactividad.md` — eventos, reglas, ideas por tipo de app
  - `06-api-referencia.md` — todos los endpoints con ejemplos de llamada
  - `07-produccion.md` — checklist de seguridad y despliegue
- [x] **Visor dentro del panel admin** (`/admin/docs`) con menú lateral,
      protegido por la sesión de administrador.
- [x] Los enlaces entre documentos se reescriben para navegar dentro del panel.
- [x] Los documentos viven en `gateway/docs/` para que se desplieguen con el
      servicio (recordar copiarlos en el Dockerfile).

**Criterio de aceptación**
- Desde `/admin` se llega a la documentación con un clic. ✅
- Cada opción del panel tiene su explicación y al menos un ejemplo. ✅

---

## 6. Seguridad (transversal a todas las fases)

- **Keys de proveedor:** solo en servidor, cifradas en reposo, nunca en logs ni en el frontend.
- **Aislamiento multi-tenant:** toda query filtra por `appId`; una app jamás ve datos/sesiones de otra.
- **Auth:** `appToken` server-to-server + JWT corto para el widget (expira).
- **CORS:** orígenes permitidos por app.
- **Webhook de eventos:** firmar los payloads (HMAC) para que nadie inyecte eventos falsos.
- **Datos sensibles:** no meter PII en URLs; cuidar qué contexto se manda al LLM.

---

## 7. Estructura de carpetas propuesta

```
AgenteIA/
├─ PLAN-AGENTE-IA.md              ← este documento
├─ gateway/                       ← el microservicio (Next.js)
│  ├─ prisma/schema.prisma
│  ├─ src/
│  │  ├─ app/api/chat/route.ts        ← conversación
│  │  ├─ app/api/events/route.ts      ← ingesta de eventos (webhook)
│  │  ├─ app/api/stream/route.ts      ← SSE push proactivo
│  │  ├─ lib/providers.ts             ← getProvider(app) con AI SDK
│  │  ├─ lib/context.ts               ← inyección de contexto
│  │  ├─ lib/tools.ts                 ← tool calling REST/MCP
│  │  ├─ lib/triggers.ts              ← motor de proactividad
│  │  └─ lib/crypto.ts                ← cifrado de keys
│  └─ Dockerfile
├─ widget/                        ← SDK React + embed iframe
│  ├─ react/AgentChat.tsx
│  └─ embed/loader.js
└─ examples/                      ← apps de prueba (planimetría demo, etc.)
```

---

## 8. Cómo empezar HOY (primeros pasos concretos de F0)

1. `mkdir gateway` dentro de `AgenteIA/` e inicializar Next.js + TypeScript.
2. Instalar: `ai @ai-sdk/openai @ai-sdk/anthropic prisma @prisma/client zod`.
3. Definir `App` mínima en Prisma y `db:push` contra un Postgres de dev.
4. Escribir `getProvider(app)` y el `POST /api/chat` con streaming.
5. Probar con una key de OpenAI y una de Claude, alternando el campo `provider`.

---

## 9. Decisiones

**Confirmadas (2026-07-25):**
1. ✅ **Las apps son propias** y modificables → sí se pueden agregar endpoints de contexto y emitir eventos. F2 y F4 se implementan con integración completa (no solo widget suelto).
2. ✅ **Widget React (paquete npm)**, NO iframe → todos los proyectos son Next.js. Componente `<AgentChat appId=... context={...} />` instalado en cada app. El embed por iframe queda como fase opcional futura solo si algún día se integra en algo no-React/de terceros.

**Pendientes por confirmar:**
3. **¿Una sola instancia del gateway** para todas las apps, o instancias separadas por cliente? → afecta deploy y aislamiento.
4. **¿Presupuesto/topes de gasto** por app desde el inicio? → afecta si F6 se adelanta.

> Cuando pasemos a implementar te doy los **IDs de modelo y detalles de pricing/caching exactos** de Claude (y OpenAI) para elegir bien por app.

---

### F8 — Historial de conversaciones ✅ HECHA
**Objetivo:** que cada usuario recupere lo que habló antes y el agente siga el
hilo entre visitas.

**Tareas**
- [x] Modelos `Conversation` y `Message`, con retención por app
      (`historyDays`, 30 por defecto, 0 = no se guarda).
- [x] Identidad del usuario por cabecera `x-user-key`, **puesta por el servidor
      de la app**, nunca por el navegador.
- [x] Endpoints de lista, lectura, borrado y continuación de conversación.
- [x] Panel del widget: conversaciones anteriores, nueva conversación y
      borrado por el propio usuario.
- [x] Tarjeta en el admin: retención, cifras y borrado total.
- [x] Borrado automático de lo caducado, sin cron.
- [x] Documentación: `docs/10-historial.md`.
- [x] Tests: `npm run test:history` (43 comprobaciones, incluida la capa HTTP).

**Decisiones que conviene recordar**

1. *La identidad la pone el servidor, no el navegador.* Si el widget mandara el
   id de usuario, bastaría con cambiarlo en las herramientas del navegador para
   leer conversaciones ajenas.
2. *Con historial activo, la base de datos manda.* El hilo se reconstruye desde
   ella y del cuerpo solo se toma el mensaje nuevo. Juntar las dos listas
   duplicaría los mensajes de la propia pestaña.
3. *Se recuerdan como máximo 20 mensajes.* Cada mensaje recuperado son tokens
   que se pagan en CADA respuesta siguiente.
4. *Leer una conversación ajena responde 404, no 403*, para no confirmar que
   existe en otra cuenta.
5. *Se guarda lo que el usuario vio*, no lo que generó el modelo: si la
   moderación cambió la respuesta, el historial coincide con la conversación
   real.
6. *El panel solo muestra cifras.* El contenido no se enseña al administrador
   ni aparece en los logs.

**De paso:** `/api/agent-demo` reimplementaba el chat por su cuenta y se había
quedado sin MCP, moderación ni respaldo. Ahora reenvía a la ruta real con las
cabeceras puestas, así que la demo prueba el mismo camino que las apps y sirve
de plantilla para el proxy.
