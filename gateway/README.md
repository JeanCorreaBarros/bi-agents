# Agente IA — Gateway (F1)

Microservicio "gateway" del agente de chat multi-app, agnóstico **OpenAI/Claude**
(vía Vercel AI SDK). Ver el plan por fases en `../PLAN-AGENTE-IA.md`.

## Estado: F1 — multi-tenant + keys por app cifradas

- Apps en **base de datos** (dev: SQLite; prod: Postgres) — ya no en memoria.
- **Key por app, cifrada en reposo** (AES-256-GCM con `ENCRYPTION_KEY`).
- Auth **server-to-server** por `appToken` (header `x-app-token`).
- `POST /api/chat` autentica por token → resuelve app → descifra su key →
  responde en **streaming** con OpenAI o Claude según la app.

Piezas clave:
- `src/lib/crypto.ts` — cifrar/descifrar secretos.
- `src/lib/db.ts` — cliente Prisma.
- `src/lib/apps.ts` — `getAppByToken`, `resolveApiKey` (descifra la key).
- `src/lib/providers.ts` — `getModel(provider, model, apiKey)` (OpenAI/Claude).
- `prisma/seed.ts` — crea apps de ejemplo con su `appToken`.
- `scripts/set-key.ts` — guarda (cifrada) la key de un proveedor por app.

## Puesta en marcha

```bash
npm install
```

Crea el `.env` (ya generado en dev con `DATABASE_URL` y `ENCRYPTION_KEY`). Si
partes de cero:

```bash
cp .env.example .env
# genera la clave de cifrado:
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# pégala en ENCRYPTION_KEY del .env
```

Crea la base y siembra las apps:

```bash
npm run db:push
npm run db:seed
```

Arranca (usa un puerto propio si tu e-commerce ocupa el 3000):

```bash
npm run dev
# o: set PORT=3100&& npm run dev   (Windows PowerShell)
```

Abre http://localhost:3000 (o el puerto elegido).

## Poner una key de proveedor (cuando la tengas)

Las keys NO van en `.env` en F1 — se guardan **por app y cifradas**:

```bash
npm run set-key -- planimetria anthropic sk-ant-...
npm run set-key -- ecommerce   openai    sk-...
```

Luego recarga la página y chatea con esa app. La key nunca se guarda ni se
loguea en claro.

## Modelos de referencia

- Claude: `claude-sonnet-5` (precio intro hasta 2026-08-31), `claude-opus-5`, `claude-haiku-4-5`
- OpenAI: `gpt-4o` (ajústalo al que uses)

## Notas

- El endpoint `GET /api/apps` devuelve el `appToken` de cada app — **es solo
  para la página de prueba local**. En producción hay que eliminarlo o protegerlo.
- **Deploy a Postgres:** cambia en `prisma/schema.prisma` el `provider` a
  `postgresql`, ajusta `DATABASE_URL`, y corre `npm run db:push`.

## Qué viene en F2

- La app envía su **contexto** de sesión (proyecto activo, usuario…).
- **Herramientas** por app (tool calling) para que el agente consulte la app.
