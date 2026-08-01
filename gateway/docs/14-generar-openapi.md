# 14. Generar el OpenAPI de tu app (para que el agente descubra tus endpoints solo)

[← Volver al índice](README.md)

Esta guía es para cuando ya tienes —o vas a tener— **muchos** endpoints que
quieres ofrecerle al agente, y declararlos uno por uno en
**[4. Herramientas](04-herramientas.md)** se vuelve lento. En vez de eso, tu
propia app publica un documento OpenAPI (el estándar de "aquí está la forma
de mi API"), y el gateway lo lee y te deja **elegir** cuáles activar — sin
escribir el nombre, la descripción ni el schema de cada uno a mano.

No sustituye a las herramientas manuales: para dos o tres endpoints, seguir
declarándolos ahí es más simple. Esto empieza a valer la pena a partir de
diez, veinte, cien endpoints — que es exactamente el caso real que motivó
que existiera.

---

## Antes de nada: ¿de verdad necesitas esto?

Si tu app tiene 4-5 endpoints para el agente, ve a
**[4. Herramientas](04-herramientas.md)** y decláralos a mano — es más rápido
que montar todo lo de aquí. Esta guía es para el caso de una app con un
backend grande (decenas o cientos de rutas), donde documentar cada una a
mano nunca se pondría al día.

---

## El principio que sostiene todo lo demás

**Nunca expongas todo tu backend de una.** Que un endpoint EXISTA en tu app
no significa que un modelo de lenguaje deba poder llamarlo. La diferencia
entre "el agente puede consultar el catálogo" y "el agente puede borrar un
pedido" no es sutil — es la diferencia entre una función útil y un
incidente.

Por eso, en cada paso de esta guía, la opción por defecto es la más
conservadora (solo lectura, nada activado hasta que tú lo actives). Se
puede abrir más después. Cerrar algo que ya se abrió mal es mucho más caro.

---

## Paso 1 — Genera el documento OpenAPI en TU app

El documento describe tus endpoints: qué ruta, qué método, qué parámetros.
El gateway nunca inspecciona tu código — solo lee este documento.

### Si tu backend es Next.js (App Router)

```bash
npm install next-swagger-doc
```

```ts
// lib/swagger.ts
import { createSwaggerSpec } from "next-swagger-doc";

export function getApiDocs() {
  return createSwaggerSpec({
    apiFolder: "app/api",
    definition: {
      openapi: "3.0.0",
      info: { title: "Mi API", version: "1.0.0" },
      // ⚠️ ver el aviso más abajo sobre este campo — casi nunca importa
      // lo que pongas aquí, pero no lo dejes vacío.
      servers: [{ url: "https://tu-dominio.com/api" }],
    },
  });
}
```

```ts
// app/api/openapi/route.ts
import { getApiDocs } from "@/lib/swagger";

export async function GET() {
  return Response.json(getApiDocs());
}
```

Y sobre **cada ruta que quieras exponer** (y solo esas — sin el comentario,
la ruta no aparece):

```ts
/**
 * @openapi
 * /productos:
 *   get:
 *     operationId: buscarProductos
 *     summary: Busca productos por nombre o categoría
 *     parameters:
 *       - name: q
 *         in: query
 *         schema: { type: string }
 *     responses:
 *       200: { description: OK }
 */
export async function GET(request: Request) { /* ... */ }
```

### Si tu backend es NestJS

Ya viene integrado — solo hace falta activarlo:

```bash
npm install @nestjs/swagger
```

```ts
// main.ts
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";

const config = new DocumentBuilder().setTitle("Mi API").setVersion("1.0").build();
const document = SwaggerModule.createDocument(app, config);
SwaggerModule.setup("docs", app, document);
```

El JSON queda en `/docs-json` (esa es la URL a usar — `/docs` es la página
visual, no el documento). Los DTOs decorados con `@ApiProperty()` salen con
el esquema completo; sin eso, sale con lo que Nest pueda inferir solo.

### Si tu backend es Express

Express no trae nada integrado — hay que añadirlo:

```bash
npm install swagger-jsdoc
```

```js
const swaggerJsdoc = require("swagger-jsdoc");

const spec = swaggerJsdoc({
  definition: {
    openapi: "3.0.0",
    info: { title: "Mi API", version: "1.0.0" },
    servers: [{ url: "https://tu-dominio.com/api" }],
  },
  apis: ["./routes/*.js"],
});

app.get("/openapi.json", (req, res) => res.json(spec));
```

Mismo principio que en Next.js: un comentario `@openapi` sobre cada ruta que
quieras documentar.

### Cualquier otro lenguaje

El principio es siempre el mismo: una librería que lee comentarios o
decoradores sobre tus rutas y arma el documento JSON. Django REST Framework
tiene `drf-spectacular`; FastAPI lo trae **integrado** (no hace falta ni
instalar nada, sirve en `/openapi.json` solo); Laravel tiene
`l5-swagger`. Busca "`<tu framework>` openapi generator" — el resultado casi
siempre es uno de estos, y el documento que producen es intercambiable.

---

## Paso 2 — Decide QUÉ exponer (la parte que más importa)

No documentes tu API entera. Documenta solo lo que el agente debería poder
tocar.

**Buenos candidatos, casi siempre:**
- Búsquedas y listados públicos (productos, artículos, categorías…)
- Consultas de "ficha" de algo por su id (un producto, un post)
- Cualquier `GET` sin datos personales de por medio

**Candidatos dudosos — piénsalo dos veces:**
- Cualquier cosa que **cree, cambie o borre** algo (`POST`, `PUT`, `PATCH`,
  `DELETE`) — el candado de solo lectura del gateway los bloquea por
  defecto, pero eso es una red de seguridad, no una razón para documentarlos
  a la ligera.
- Rutas que devuelven datos de UN usuario concreto (pedidos, direcciones) —
  bien si tu sistema de permisos ya filtra por quién pregunta; mal si
  cualquiera con el token del agente vería los datos de cualquiera.
- Rutas de administración — ver el aviso de autenticación más abajo.

Si usas Next.js con comentarios `@openapi`, esta decisión es literal: **el
comentario es la decisión**. Una ruta sin comentario, sin importar cuánto
"debería" estar documentada, no existe para el gateway. Documenta solo lo
que ya decidiste que sí.

---

## Paso 3 — La trampa del campo `servers` (léela, en serio)

Todo generador de OpenAPI pide un campo `servers`/`host` con la URL base de
tu API. Es una **declaración** — la escribes tú, y en la práctica viene mal
la mitad de las veces: un `https://api.ejemplo.com` de plantilla que nadie
cambió, o la URL de producción mientras pruebas en local.

Esto pasó de verdad construyendo este mismo sistema: se dejó el
`https://tu-dominio.com/api` de ejemplo sin cambiar, y las herramientas
importadas quedaron apuntando a un dominio que no existe — el agente
"buscaba" productos y siempre fallaba, en silencio, porque el error de red
no se distingue a simple vista de "no hay resultados".

**El gateway ya se defiende de esto solo**: al importar, usa el servidor
desde el que **de verdad pudo leer** el documento (no lo que el documento
declare), y solo conserva de `servers` la ruta (`/api`, `/v1`…). Así que en
la mayoría de los casos, no tienes que hacer nada extra — pero **si tu
documentación vive en un servidor distinto de tu API**, revisa la URL base
que te proponga el importador antes de guardar: ahí es donde este truco no
alcanza a adivinar por ti.

---

## Paso 4 — Impórtalo en el gateway

Tres formas, según cuánto control quieras:

### A) Desde el panel (control total, un humano decide)

Agente → Capacidades → **Importar API (Swagger)** → pega la URL de tu
`/openapi.json`. Verás la lista completa antes de guardar nada: marca qué
método, con los botones "Solo lectura / Todos / Ninguno" para ir rápido.

👉 Detalle completo en **[2. Panel de administración](02-panel-admin.md)**.

### B) Server-to-server, sin entrar al panel

Para sincronizar automáticamente después de cada despliegue tuyo:

```bash
curl -X POST https://tu-gateway.com/api/apps/sync-openapi \
  -H "x-app-token: app_xxxxx" \
  -H "Content-Type: application/json" \
  -d '{"specUrl":"https://tu-dominio.com/api/openapi"}'
```

Sin nadie marcando casillas: los endpoints que ya tenías activados se
quedan como estaban, los nuevos se activan solo si son `GET`. Detalle
completo en **[6. Referencia de API](06-api-referencia.md#post-apiappssync-openapi)**.

### C) Desde el propio widget (si usas `bivoo-agent-widget`)

Si tu app instaló el widget con su [módulo de servidor](https://github.com/JeanCorreaBarros/WidGet_Bi-voo_Agents#1-el-proxy-obligatorio-sea-cual-sea-tu-frontend),
el engranaje del widget trae un panel de "Herramientas" donde pegar la URL
y sincronizar, sin pasar por ninguno de los dos anteriores.

---

## Paso 5 — Autenticación (si tus endpoints la piden)

Si los endpoints que expusiste son **públicos** (como el catálogo de una
tienda), no hace falta nada más — el gateway los llama directo.

Si piden algo, hoy hay que ponerlo a mano al importar (o al reimportar):
una cabecera fija, tipo `Authorization: Bearer xxxxx`, que el gateway
manda en cada llamada a esa API. Se guarda cifrada, no se vuelve a
enseñar.

**Ojo con un caso concreto:** si tus rutas de administración comprueban una
cookie de sesión de navegador (lo normal), esa cabecera fija **no sirve** —
el gateway no tiene ninguna sesión que mandar. Para exponer ese tipo de
rutas hace falta un camino de autenticación aparte, pensado para llamadas
de máquina (una API key propia, comprobada en tu backend igual que ya
compruebas `x-tool-secret` en las herramientas manuales — ver
**[Autenticar las llamadas](04-herramientas.md#autenticar-las-llamadas)**).
Si tus endpoints ya tienen algo así, perfecto; si no, es trabajo aparte,
no algo que resuelva la importación por sí sola.

---

## Paso 6 — Nómbralos bien

El nombre que ve el agente sale de `operationId`. Sin uno, el gateway le
pone un nombre derivado del método y la ruta (`get_productos_id`) —
funciona, pero es menos claro para el modelo que uno explícito.

```ts
/**
 * @openapi
 * /productos/{id}:
 *   get:
 *     operationId: obtenerProducto   👈 esto es lo que ve el agente
 *     summary: Ficha completa de un producto por su slug
 */
```

Mismo criterio que en las herramientas manuales
(**[La descripción es lo más importante](04-herramientas.md#la-descripción-es-lo-más-importante)**):
el `summary` es lo que el modelo lee para decidir si usa el endpoint. Sé
explícito sobre **cuándo** usarlo, no solo sobre qué hace.

---

## Checklist antes de dar por hecho el trabajo

- [ ] El documento responde en JSON (no YAML) en una URL alcanzable por el gateway
- [ ] Solo tiene comentarios `@openapi` en los endpoints que de verdad quieres exponer — no toda la API
- [ ] Cada uno tiene `operationId` y `summary` explícitos
- [ ] Revisaste la URL base que propone el importador antes de guardar
- [ ] Los que no son `GET` los revisaste uno por uno — no los activaste "porque ya estaban en la lista"
- [ ] Si algún endpoint pide autenticación, la pusiste al importar (o resolviste el caso de la cookie de sesión)
- [ ] Probaste al menos un endpoint real desde el chat, no solo viste que "se importó bien"

---

## Siguiente paso

👉 **[6. Referencia de API](06-api-referencia.md)** — el endpoint de
sincronización, con todos los detalles de qué acepta y qué devuelve.
