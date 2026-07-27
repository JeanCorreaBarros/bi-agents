# agentsIApp — Gateway de agentes IA

Microservicio central que sirve un **agente de chat embebible** a varias
aplicaciones a la vez. Cada app tiene su propia personalidad, proveedor,
herramientas y clave — todo configurable desde un panel, sin tocar código.

Provider-agnóstico: **OpenAI o Claude** según la app, cambiando un campo.

```
┌──────────────┐                                    ┌────────────┐
│  App A       │                                    │  OpenAI    │
│ (planimetría)│◄──┐                            ┌──►│            │
├──────────────┤   │    ┌──────────────────┐    │   ├────────────┤
│  App B       │◄──┼───►│  AGENT GATEWAY   │◄───┼──►│  Claude    │
│ (e-commerce) │   │    │                  │    │   └────────────┘
├──────────────┤   │    │ · claves cifradas│    │
│  App C ...   │◄──┘    │ · config por app │    │
└──────────────┘        │ · herramientas   │    │
   widget React         │ · proactividad   │    │
                        └──────────────────┘    │
                                 │              │
                            ┌────────┐          │
                            │Postgres│          │
                            └────────┘          │
```

## Qué hace

| | |
|---|---|
| **Multi-app** | Un gateway, varios agentes. Alta desde el panel, sin desplegar |
| **Claves cifradas** | AES-256-GCM en reposo. Nunca llegan al navegador |
| **Herramientas** | El agente consulta datos reales de tu app cuando los necesita |
| **MCP** | Registras una URL y descubre solas las herramientas que expone |
| **Proactividad** | Recomienda ante eventos de tu app, sin que le pregunten |
| **Historial** | Cada usuario recupera sus conversaciones anteriores |
| **Moderación** | Filtros de entrada y salida, y respaldo si el proveedor se cae |
| **Panel** | Configuración visual, lienzo del flujo y documentación integrada |

## Arrancar en local

Necesitas Docker (para PostgreSQL) y Node 22.

```bash
cd gateway
cp .env.example .env
```

Genera la clave maestra y pégala en `ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Levanta la base de datos, crea las tablas y arranca:

```bash
docker compose up -d
npm install
npm run db:push
npm run dev
```

Panel en http://localhost:3000/admin

## Pruebas

```bash
npm test
```

Cinco suites, sin red ni claves de proveedor: no cuesta nada correrlas.

## Desplegar

Imagen Docker lista en `gateway/Dockerfile`. Variables necesarias:

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | PostgreSQL |
| `ENCRYPTION_KEY` | Cifra las claves de proveedor. **La misma siempre** |
| `ADMIN_PASSWORD` | Acceso inicial al panel |
| `ENABLE_DEV_PAGES` | `0` en producción |

Guía completa en [`gateway/docs/07-produccion.md`](gateway/docs/07-produccion.md).

## Documentación

Doce guías en español, visibles también dentro del panel en `/admin/docs`:

[Índice](gateway/docs/README.md) ·
[Instalación](gateway/docs/01-instalacion.md) ·
[Panel](gateway/docs/02-panel-admin.md) ·
[Widget](gateway/docs/03-integrar-widget.md) ·
[Herramientas](gateway/docs/04-herramientas.md) ·
[Proactividad](gateway/docs/05-proactividad.md) ·
[API](gateway/docs/06-api-referencia.md) ·
[Producción](gateway/docs/07-produccion.md) ·
[MCP](gateway/docs/08-mcp.md) ·
[Moderación y logs](gateway/docs/09-endurecimiento.md) ·
[Historial](gateway/docs/10-historial.md) ·
[Easypanel](gateway/docs/11-easypanel.md)

El plan por fases del proyecto está en [`PLAN-AGENTE-IA.md`](PLAN-AGENTE-IA.md).

## Stack

Next.js 15 · React 19 · TypeScript · Vercel AI SDK v5 · Prisma · PostgreSQL
