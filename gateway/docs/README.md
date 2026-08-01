# Documentación — Agente IA Gateway

Un microservicio que sirve un **agente de chat embebible** a varias aplicaciones
a la vez. Cada app tiene su propia personalidad, su proveedor de IA, sus
herramientas y su clave — todo configurable desde un panel, sin tocar código.

---

## Índice

| Guía | Para qué |
|------|----------|
| [1. Instalación y primeros pasos](01-instalacion.md) | Levantar el gateway y crear tu primer asistente |
| [2. Panel de administración](02-panel-admin.md) | Qué hace **cada opción** del panel, con ejemplos |
| [3. Integrar el widget](03-integrar-widget.md) | Meter el chat en tus apps Next.js |
| [4. Herramientas (tool calling)](04-herramientas.md) | Que el agente consulte datos reales de tu app |
| [5. Proactividad](05-proactividad.md) | Que recomiende solo, sin que le pregunten |
| [6. Referencia de API](06-api-referencia.md) | Todos los endpoints, con ejemplos de llamada |
| [7. Llevarlo a producción](07-produccion.md) | Checklist de seguridad y despliegue |
| [8. Servidores MCP](08-mcp.md) | Una URL en vez de declarar herramienta por herramienta |
| [9. Moderación, respaldo y logs](09-endurecimiento.md) | Filtros, qué pasa si el proveedor se cae, y trazas |
| [10. Historial de conversaciones](10-historial.md) | Que cada usuario recupere lo que habló antes |
| [11. Desplegar en Easypanel](11-easypanel.md) | Paso a paso, de cero a producción con HTTPS |
| [12. Roles, permisos y auditoría](12-roles-y-permisos.md) | Que cada usuario solo pueda lo que su rol permite |
| [13. Archivos, Excel, Word y Google](13-mcps-integrados.md) | Los MCP que ya vienen dentro del gateway |
| [14. Generar el OpenAPI de tu app](14-generar-openapi.md) | Que el agente descubra tus endpoints solo, en vez de declararlos uno a uno |

---

## ¿Qué es esto y por qué?

El problema: tienes varios proyectos y quieres un asistente de IA en cada uno,
pero **no quieres montar un chatbot distinto por proyecto**, ni repartir tus
claves de OpenAI/Anthropic por todos lados.

La solución: un solo servicio central (el **gateway**) que:

- Guarda las claves **cifradas** y las usa solo en el servidor.
- Sabe qué personalidad, modelo y herramientas corresponden a cada app.
- Expone un widget que metes en cualquier app con 3 líneas.

```
┌──────────────┐                                    ┌────────────┐
│  App A        │                                    │  OpenAI    │
│ (planimetría) │◄──┐                            ┌──►│            │
├──────────────┤   │    ┌──────────────────┐    │   ├────────────┤
│  App B        │◄──┼───►│  AGENT GATEWAY   │◄───┼──►│  Claude    │
│ (e-commerce)  │   │    │                  │    │   │            │
├──────────────┤   │    │  · claves cifradas│    │   └────────────┘
│  App C ...    │◄──┘    │  · config por app │    │
└──────────────┘        │  · herramientas   │    │
   widget                │  · proactividad   │    │
                         └──────────────────┘    │
                                 │                │
                            ┌────────┐            │
                            │Base de │            │
                            │ datos  │            │
                            └────────┘            │
```

---

## Los tres conceptos que hay que entender

### 1. App

Cada aplicación tuya que tenga un asistente es una **app** en el gateway.
Define su nombre, su ícono, qué modelo usa, cómo se comporta y qué puede hacer.

Ejemplo: `planimetria` usa Claude y sabe de planos; `ecommerce` usa GPT-4o y
sabe de productos y pedidos.

### 2. appToken

Cada app tiene un **token secreto** que la identifica ante el gateway.
Vive en el servidor de tu aplicación, **nunca en el navegador**.

### 3. Widget

El componente `<AgentChat/>` que metes en tu app. Se auto-configura: pregunta
al gateway qué nombre, ícono, color y permisos tiene esa app.

---

## Ruta rápida

Si es tu primera vez, sigue este orden:

1. **[Instalación](01-instalacion.md)** → levanta el gateway (5 min)
2. **[Panel admin](02-panel-admin.md)** → crea tu app y pega tu clave
3. **[Integrar el widget](03-integrar-widget.md)** → mételo en tu proyecto

Con eso ya tienes un asistente funcionando. Lo demás (herramientas,
proactividad) lo añades cuando lo necesites.

---

## Estructura del proyecto

```
AgenteIA/
├─ PLAN-AGENTE-IA.md      ← plan por fases del proyecto
├─ docs/                  ← esta documentación
└─ gateway/               ← el microservicio
   ├─ prisma/schema.prisma   modelo de datos
   ├─ src/
   │  ├─ app/api/            endpoints
   │  ├─ app/admin/          panel de administración
   │  └─ lib/                lógica (claves, proveedores, herramientas…)
   └─ widget/                el componente para tus apps
```
