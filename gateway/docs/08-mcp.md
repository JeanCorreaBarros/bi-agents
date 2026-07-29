# 8 · Servidores MCP

Las **herramientas** de la guía anterior las declaras tú, una por una: nombre,
descripción, endpoint y parámetros. Funciona muy bien cuando son pocas y
cambian poco.

**MCP** (Model Context Protocol) le da la vuelta: registras **una sola URL** y
el gateway le pregunta al servidor *"¿qué sabes hacer?"* cada vez que alguien
conversa. Si mañana añades una herramienta nueva en tu servidor, **el agente la
ve sola**, sin que entres al panel.

---

## Cuándo usar cada cosa

| | Herramientas | MCP |
|---|---|---|
| Das de alta | Cada herramienta | Una URL |
| Añadir una nueva | Entras al panel | No haces nada |
| Quién define el schema | Tú, en el panel | Tu servidor |
| Bueno para | 2–5 cosas estables | Muchas, o que cambian |
| Lo que monta tu app | Un endpoint normal | Un servidor MCP |

No hay que elegir: **puedes tener las dos a la vez**. El agente recibe todo
junto.

---

## Darlo de alta

En el panel, tarjeta **Servidores MCP** → *Añadir servidor MCP*:

- **Nombre corto** — solo para identificarlo aquí (`tienda`, `crm`…).
- **Transporte** — `HTTP` salvo que tu servidor sea antiguo y solo hable `SSE`.
- **URL** — el endpoint MCP, por ejemplo `https://miapp.com/mcp`.
- **Cabecera de autenticación** *(opcional)* — formato `Nombre: valor`,
  normalmente `Authorization: Bearer xxxxx`.

> La cabecera se guarda **cifrada** igual que las claves de los proveedores, y
> no se vuelve a mostrar. Si la dejas vacía, no se envía ninguna.

---

## Probar antes de confiar

Cada servidor de la lista tiene un botón **Probar**. El gateway se conecta,
pide la lista de herramientas y te enseña lo que llegó:

- ✅ *"3 herramientas: consultar_inventario, estado_envio, crear_ticket"*
- ❌ *"No responde: HTTP 401…"*

Úsalo siempre después de darlo de alta. Es la forma de ver **exactamente lo que
va a recibir el agente**, sin adivinar.

---

## Probarlo sin montar nada

El gateway trae un servidor MCP de mentira para que veas el flujo completo:

```
http://localhost:3000/api/mock/mcp
```

Da de alta un servidor con esa URL, pulsa **Probar** y verás dos herramientas
de ejemplo (`consultar_inventario` y `estado_envio`). Luego escríbele al chat
*"¿cuántas unidades quedan del SKU A-100?"* y el agente la llamará solo.

El código está en `src/app/api/mock/mcp/route.ts` y sirve de ejemplo mínimo si
vas a montar el tuyo.

---

## Conectar y desconectar

Un servidor se puede **desconectar sin borrarlo**: sigue guardado con su url y
su autenticación, pero el agente deja de verlo. Sirve para probar cómo se
comporta sin él.

También se hace desde el lienzo del flujo: el grupo **MCP** cuelga del agente y
cada servidor es un nodo que puedes conectar o desconectar.

---

## Qué pasa si el servidor se cae

Nada grave, y esto es a propósito:

- Cada conexión tiene **8 segundos** de límite.
- Si un servidor no responde, **se ignora** y el chat sigue con el resto.
- El fallo se registra en la consola del gateway con el nombre del servidor.

Es decir: un servidor MCP caído hace que el agente pierda esas herramientas,
pero **no rompe la conversación**.

---

## Nombres repetidos

Si una herramienta MCP se llama igual que una que declaraste a mano, o que otra
de un segundo servidor, el gateway le antepone el nombre del servidor:

```
consultar_stock          ← la tuya, declarada a mano
tienda_consultar_stock   ← la del servidor MCP "tienda"
```

Así el modelo puede distinguirlas y ninguna se pierde.

---

## Montar tu propio servidor

Un servidor MCP sobre HTTP es JSON-RPC 2.0 en un único endpoint. Debe atender:

| Método | Qué devuelve |
|---|---|
| `initialize` | Versión del protocolo y capacidades |
| `notifications/initialized` | Nada (202) |
| `tools/list` | La lista de herramientas con su JSON Schema |
| `tools/call` | El resultado de ejecutar una |

Detalles que el gateway respeta y tu servidor puede usar:

- Puede responder en `application/json` **o** en `text/event-stream`.
- Si devuelves la cabecera `Mcp-Session-Id` al inicializar, el gateway la
  repite en todas las peticiones siguientes.
- Si mandas `structuredContent`, se le pasa al modelo tal cual (mejor que
  texto suelto).
- Al terminar, el gateway envía `DELETE` para cerrar la sesión.

La forma más rápida de empezar es copiar `src/app/api/mock/mcp/route.ts` a tu
propia app y cambiar las herramientas.

---

## Seguridad

Lo mismo que con las herramientas normales:

- **Autentica tu servidor MCP.** Si está abierto en internet, cualquiera puede
  llamarlo. Usa la cabecera de autenticación.
- **No expongas nada destructivo.** El modelo decide cuándo llamar; si tienes
  una herramienta `borrar_cliente`, la va a poder llamar.
- **Valida los argumentos en tu servidor**, no confíes en que el modelo mande
  lo que dice el schema.

### Permiso requerido (por rol)

Un servidor MCP puede exigir un permiso (campo *Permiso requerido*, ej.
`products:edit`). Si el usuario no trae ese permiso en `x-user-scopes`, el
gateway **ni se conecta** a ese servidor: sus herramientas no existen para ese
chat. Además, en cada petición MCP viajan `x-user-key` y `x-user-scopes` para
que tu servidor pueda re-validar por su cuenta. Ver la sección "Permisos por
rol" de la [guía de herramientas](04-herramientas.md).
