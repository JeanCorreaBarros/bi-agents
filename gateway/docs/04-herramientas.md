# 4. Herramientas (tool calling)

[← Volver al índice](README.md)

Las herramientas permiten que el agente **consulte datos reales** de tu
aplicación en lugar de responder solo con lo que sabe.

---

## El problema que resuelven

Sin herramientas:

> **Usuario:** ¿Dónde está mi pedido 4021?
> **Agente:** No tengo acceso a la información de pedidos. Te recomiendo
> consultar el apartado "Mis pedidos"…

Con herramientas:

> **Usuario:** ¿Dónde está mi pedido 4021?
> **Agente:** Su pedido salió ayer de nuestro almacén y llega el jueves 14.
> El número de seguimiento es TR-88291.

En el segundo caso el agente **llamó a tu API** y usó el dato real.

---

## Cómo funciona

```
1. Usuario pregunta algo
2. El agente detecta que necesita un dato → pide usar la herramienta
3. El gateway hace POST al endpoint que configuraste
4. Tu API responde con los datos
5. El agente redacta la respuesta usando ese dato real
```

Todo automático. Tú solo defines la herramienta y expones el endpoint.

---

## Crear una herramienta

En `/admin` → despliega la app → **Herramientas** → *+ Añadir herramienta*.

Cuatro campos:

| Campo | Qué es |
|-------|--------|
| **Nombre** | Identificador. Sin espacios, en minúsculas |
| **Endpoint** | La URL de tu app que el gateway llamará |
| **Descripción** | **Cuándo** debe usarla el agente (lo lee él) |
| **Schema** | Qué parámetros necesita, en JSON Schema |

---

## La descripción es lo más importante

El agente decide si usar la herramienta **basándose en la descripción**. Si
está mal escrita, no la usará (o la usará cuando no debe).

❌ **Mal** — no dice cuándo usarla:
```
Consulta pedidos
```

✅ **Bien** — dice exactamente cuándo:
```
Consulta el estado y la fecha de entrega de un pedido a partir de su número.
Úsala siempre que el usuario pregunte por el estado, la ubicación o la fecha
de llegada de un pedido concreto.
```

**Regla práctica:** escribe la descripción como si le explicaras a un empleado
nuevo en qué momento debe consultar ese sistema.

---

## El schema (parámetros)

Describe qué datos necesita la herramienta, en formato **JSON Schema**:

```json
{
  "type": "object",
  "properties": {
    "numeroPedido": {
      "type": "string",
      "description": "Número de pedido, ej: 4021"
    }
  },
  "required": ["numeroPedido"]
}
```

- `properties` → los parámetros
- `description` de cada uno → ayuda al agente a rellenarlo bien
- `required` → cuáles son obligatorios

**Tipos disponibles:** `string`, `number`, `integer`, `boolean`, `array`,
`object`.

Con opciones cerradas (recomendado cuando aplica):

```json
{
  "type": "object",
  "properties": {
    "periodo": {
      "type": "string",
      "enum": ["hoy", "semana", "mes"],
      "description": "Periodo del informe"
    }
  },
  "required": ["periodo"]
}
```

---

## El endpoint en tu app

El gateway hace un **POST** con los argumentos dentro de `args`:

```json
{ "args": { "numeroPedido": "4021" } }
```

Tu endpoint debe devolver **JSON**. Ejemplo en Next.js:

```ts
// app/api/tools/pedido/route.ts
export async function POST(req: Request) {
  const { args } = await req.json();

  const pedido = await db.pedido.findUnique({
    where: { numero: args.numeroPedido },
  });

  if (!pedido) {
    return Response.json({ error: "Pedido no encontrado" });
  }

  return Response.json({
    numero: pedido.numero,
    estado: pedido.estado,
    fechaEntrega: pedido.fechaEntrega,
    seguimiento: pedido.tracking,
  });
}
```

> 💡 **Devuelve solo lo que el agente necesita.** Todo lo que devuelvas entra
> en su contexto y consume tokens. No devuelvas el registro entero de la base
> de datos si con cuatro campos basta.

**Si algo falla:** devuelve un mensaje claro (`{ "error": "..." }`). El agente
lo entenderá y se lo explicará al usuario, en vez de romperse.

---

## Ejemplo completo: consultar un pedido

**En el panel:**

| Campo | Valor |
|-------|-------|
| Nombre | `consultar_pedido` |
| Endpoint | `https://mitienda.com/api/tools/pedido` |
| Descripción | `Consulta el estado y la fecha de entrega de un pedido por su número. Úsala cuando el usuario pregunte por el estado o la llegada de un pedido.` |

**Schema:**
```json
{
  "type": "object",
  "properties": {
    "numeroPedido": {
      "type": "string",
      "description": "Número de pedido, ej: 4021"
    }
  },
  "required": ["numeroPedido"]
}
```

**Resultado en el chat:**

> **Usuario:** hola, el pedido 4021 no me ha llegado
> *(el agente llama a `consultar_pedido` con `{numeroPedido: "4021"}`)*
> **Agente:** Su pedido 4021 salió del almacén el día 12 y la entrega está
> prevista para el jueves 14. Puede seguirlo con el código TR-88291.

---

## Probar sin tener la API lista

El gateway trae un endpoint de pruebas que devuelve lo que le mandes:

```
http://localhost:3000/api/mock/tool
```

Crea una herramienta apuntando ahí y verás el flujo completo funcionando
antes de escribir tu API real.

---

## Varias herramientas

Puedes tener las que quieras. El agente elige según la pregunta:

| Herramienta | Cuándo la usa |
|-------------|---------------|
| `consultar_pedido` | "¿dónde está mi pedido?" |
| `buscar_producto` | "¿tienen tornillos de 8mm?" |
| `calcular_envio` | "¿cuánto cuesta enviar a Medellín?" |

Incluso puede encadenarlas: buscar un producto y luego calcular su envío, en
una sola respuesta.

---

## Buenas prácticas

**1. Una herramienta = una tarea concreta.**
Mejor `consultar_pedido` y `cancelar_pedido` por separado que un
`gestionar_pedido` que hace de todo.

**2. Nombres descriptivos.**
`consultar_inventario` es mejor que `getData`.

**3. Cuidado con las acciones destructivas.**
Una herramienta que cancela pedidos o borra datos puede ser invocada por el
agente si cree que corresponde. Ponle confirmación del lado de tu API.

**4. Responde rápido.**
Cada llamada añade espera a la respuesta. Si tu consulta tarda 5 segundos, el
usuario espera 5 segundos de más.

---

## Permisos por rol (quién puede usarla)

Cada herramienta puede exigir un **permiso** (campo *Permiso requerido* al
crearla, ej. `orders:view`). Funciona así:

- El servidor de tu app manda los permisos del usuario en la cabecera
  `x-user-scopes` (junto al `x-app-token`), en formato plano separado por
  comas: `orders:view,products:edit`. El valor `*` significa acceso total.
- Una herramienta cuyo permiso el usuario **no** trae, **ni se le ofrece al
  modelo**: para ese usuario no existe, la pida como la pida.
- Sin *Permiso requerido*, la herramienta está disponible para todos.

Al ejecutar una herramienta, el gateway reenvía `x-user-key` y
`x-user-scopes` a tu endpoint: tu API puede **re-validar** el permiso contra
su propia base de datos (defensa en profundidad).

> Los scopes los pone **el servidor** de tu app, nunca el navegador — igual
> que el appToken. Si vinieran del navegador, cualquiera podría inventárselos.

---

## Autenticar las llamadas

Para que tu API sepa que la llamada viene del gateway y no de cualquiera que
conozca la URL:

1. En `/admin` → app → **Seguridad** → *Secreto para herramientas* →
   **Generar** → **Guardar**
2. Copia el mismo valor en el `.env` de tu app
3. Compruébalo en el endpoint:

```ts
export async function POST(req: Request) {
  if (req.headers.get("x-tool-secret") !== process.env.TOOL_SECRET) {
    return new Response("No autorizado", { status: 401 });
  }
  const { args } = await req.json();
  // …
}
```

El gateway envía ese secreto en la cabecera `x-tool-secret` en cada llamada.

> ⏱️ **Tiempo de espera:** si tu endpoint tarda más de 10 segundos, el gateway
> corta y le dice al agente que la herramienta no respondió. Así una API lenta
> no deja el chat colgado.

---

## ¿Muchos endpoints? No los declares uno por uno

Si tu app tiene diez, veinte o cien endpoints que quieres ofrecerle al
agente, declararlos aquí a mano deja de ser práctico. El gateway puede leer
el documento OpenAPI/Swagger de tu propia app y dejarte **elegir** cuáles
activar, sin escribir el nombre, la descripción ni el schema de cada uno.

👉 **[14. Generar el OpenAPI de tu app](14-generar-openapi.md)** — guía
completa, con el porqué de cada decisión (qué exponer, qué no, la trampa
más común al configurarlo).

---

## Siguiente paso

👉 **[5. Proactividad](05-proactividad.md)** — que recomiende sin que pregunten
