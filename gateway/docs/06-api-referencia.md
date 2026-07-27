# 6. Referencia de API

[← Volver al índice](README.md)

Todos los endpoints del gateway.

---

## Formas de autenticación

| Tipo | Cómo | Para qué |
|------|------|----------|
| **appToken** | Header `x-app-token: app_...` | Que tu app hable con el gateway |
| **Sesión admin** | Cookie tras iniciar sesión | El panel de administración |
| **Ninguna** | — | Endpoints de desarrollo (⚠️ ver [Producción](07-produccion.md)) |

---

# Endpoints para tu aplicación

Se llaman **desde el servidor** de tu app (llevan el token).

## `POST /api/chat`

Envía mensajes y recibe la respuesta en streaming.

**Cabeceras**
```
x-app-token: app_xxxxx
Content-Type: application/json
```

**Cuerpo**
```json
{
  "messages": [
    { "role": "user", "content": "¿Cuánto mide la planta 3?" }
  ],
  "context": { "proyecto": "Edificio Norte" }
}
```

| Campo | Obligatorio | Qué es |
|-------|-------------|--------|
| `messages` | Sí | Historial. `role`: `user` \| `assistant` |
| `context` | No | Estado de tu app; se añade al prompt de sistema |

**Con imagen** (si la app lo permite):
```json
{
  "messages": [{
    "role": "user",
    "content": [
      { "type": "text", "text": "¿Qué ves aquí?" },
      { "type": "image", "image": "data:image/png;base64,iVBORw0..." }
    ]
  }]
}
```

**Respuesta:** texto plano en streaming.

**Errores**

| Código | Causa |
|--------|-------|
| `401` | Token inválido o ausente |
| `400` | Falta `messages`, o la app no tiene clave configurada |

**Ejemplo**
```bash
curl -N -X POST http://localhost:3000/api/chat \
  -H "x-app-token: app_xxxxx" \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Hola"}]}'
```

---

## `GET /api/chat`

Metadatos de la app, para que el widget se auto-configure.

**Respuesta**
```json
{
  "name": "Asistente de Planos",
  "avatarEmoji": "📐",
  "accentColor": "#363a52",
  "allowImages": true,
  "allowVoice": false
}
```

---

## `GET /api/chat?sse=1&session=<id>`

Canal de **sugerencias proactivas** (Server-Sent Events).

| Parámetro | Qué es |
|-----------|--------|
| `sse=1` | Activa el modo canal |
| `session` | Opcional. Solo recibe lo dirigido a esta sesión |

**Mensajes que llegan**
```
data: {"type":"ready"}

data: {"id":"...","type":"suggestion","eventType":"carrito_abandonado",
       "message":"Veo que…","createdAt":"2026-07-25T…"}
```

Cada 25 segundos manda un comentario (`: ping`) para mantener viva la
conexión. El navegador reconecta solo si se corta.

---

## `POST /api/events`

Avisa de un evento para evaluar si amerita una recomendación proactiva.

**Cuerpo**
```json
{
  "type": "carrito_abandonado",
  "payload": { "total": 84.5, "minutosInactivo": 12 },
  "sessionKey": "usuario-42"
}
```

**Respuesta**
```json
{ "outcome": "sugerido", "message": "…", "delivered": 1 }
```

`outcome`: `sugerido` · `descartado` · `sin_regla` · `cooldown` · `error`

👉 Detalles en **[5. Proactividad](05-proactividad.md)**

---

# Endpoints de administración

Requieren haber iniciado sesión (cookie). Responden `401` si no.

## Sesión

### `POST /api/admin/login`
```json
{ "password": "tu-contraseña" }
```
Devuelve una cookie de sesión válida 8 horas.

### `POST /api/admin/logout`
Cierra la sesión.

---

## Apps

### `GET /api/admin/apps`

Lista todas las apps con su configuración completa.

```json
{
  "apps": [{
    "id": "cms0...",
    "slug": "ecommerce",
    "name": "Asistente de Tienda",
    "provider": "openai",
    "model": "gpt-4o",
    "temperature": 0.7,
    "systemPrompt": "…",
    "avatarEmoji": "🛒",
    "accentColor": "#363a52",
    "allowImages": true,
    "allowVoice": false,
    "proactive": true,
    "proactiveCooldownSec": 120,
    "showUsage": false,
    "usageTotal": 1034,
    "appToken": "app_xxxxx",
    "keys": ["openai"],
    "tools": [...],
    "rules": [...]
  }]
}
```

> Nunca devuelve las claves de API en claro; solo qué proveedores tienen una
> (`keys`).

### `POST /api/admin/apps`

Crea una app.

```json
{
  "slug": "soporte",
  "name": "Asistente de Soporte",
  "provider": "anthropic",
  "model": "claude-sonnet-5",
  "temperature": 0.5,
  "systemPrompt": "Eres…"
}
```

Obligatorios: `slug`, `name`, `provider`, `model`.
Devuelve `409` si el slug ya existe.

### `PATCH /api/admin/apps/{id}`

Actualiza. Manda **solo** los campos que cambian:

```json
{ "allowImages": true, "proactive": true }
```

Campos admitidos: `name`, `provider`, `model`, `systemPrompt`, `temperature`,
`active`, `showUsage`, `avatarEmoji`, `accentColor`, `allowImages`,
`allowVoice`, `proactive`, `proactiveCooldownSec`.

> `accentColor` debe ser hexadecimal de 6 dígitos (`#363a52`). Otros valores
> se ignoran.

### `DELETE /api/admin/apps/{id}`

Elimina la app y todo lo asociado (claves, herramientas, reglas).

---

## Claves de API

### `POST /api/admin/apps/{id}/key`
```json
{ "provider": "openai", "key": "sk-..." }
```
Se cifra antes de guardarse.

### `DELETE /api/admin/apps/{id}/key?provider=openai`

---

## Herramientas

### `POST /api/admin/apps/{id}/tools`
```json
{
  "name": "consultar_pedido",
  "description": "Consulta el estado de un pedido. Úsala cuando…",
  "endpoint": "https://mitienda.com/api/tools/pedido",
  "schema": "{\"type\":\"object\",\"properties\":{...}}"
}
```
`schema` va como **texto** con JSON válido dentro. Si no es válido, `400`.
Si el nombre ya existe, lo actualiza.

### `DELETE /api/admin/apps/{id}/tools?name=consultar_pedido`

---

## Reglas de proactividad

### `POST /api/admin/apps/{id}/rules`
```json
{
  "eventType": "carrito_abandonado",
  "instruction": "Si supera $50 y lleva 10 min parado, ofrece ayuda.",
  "enabled": true
}
```

### `DELETE /api/admin/apps/{id}/rules?eventType=carrito_abandonado`

---

# Endpoints de desarrollo

⚠️ **Pensados solo para desarrollo local.**

### `GET /api/apps`

Lista las apps activas **incluyendo sus appToken**. Sirve a las páginas de
prueba (`/` y `/demo`).

> 🔴 **Hay que eliminarlo o protegerlo antes de producción.** Cualquiera que
> acceda obtiene los tokens de todas tus apps.

### `GET /api/usage?slug=<slug>`

Consumo acumulado de tokens. Solo responde si esa app tiene el contador
activado.

```json
{ "enabled": true, "requests": 3, "inputTokens": 927,
  "outputTokens": 107, "totalTokens": 1034 }
```

### `POST /api/mock/tool`

Endpoint de prueba para herramientas: devuelve lo que le mandes. Útil para
probar el flujo sin tener tu API lista.

### `/api/agent-demo`

Proxy interno de la página `/demo`. Resuelve la app por `?slug=` en vez de por
token — solo funciona dentro del propio gateway.

| Llamada | Qué hace |
|---------|----------|
| `GET /api/agent-demo?slug=X` | Metadatos |
| `GET /api/agent-demo?slug=X&sse=1&session=Y` | Canal de sugerencias |
| `POST /api/agent-demo?slug=X` | Chat |
| `POST /api/agent-demo/event?slug=X` | Simular un evento |

---

## Siguiente paso

👉 **[7. Llevarlo a producción](07-produccion.md)**
