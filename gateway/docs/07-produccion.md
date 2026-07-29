# 7. Llevarlo a producción

[← Volver al índice](README.md)

Lo que hay que revisar antes de exponer el gateway a usuarios reales.

---

## Checklist de seguridad

### ✅ Ya resuelto en el código

Estas protecciones vienen incorporadas — solo tienes que configurarlas:

| Protección | Cómo funciona |
|------------|---------------|
| **Sin fuga de tokens** | Ningún endpoint devuelve `appToken` al navegador. Las páginas de prueba trabajan por `slug` contra el proxy interno |
| **Páginas de prueba apagadas** | `/`, `/demo` y `/api/apps` se desactivan solos con `NODE_ENV=production` |
| **Límite de peticiones** | Por app, configurable en el panel (sección *Seguridad*) |
| **Orígenes permitidos** | Por app, en el panel |
| **Herramientas autenticadas** | Secreto por app enviado en `x-tool-secret` |
| **Avisos de configuración** | El panel avisa si la contraseña es débil |

> Si necesitas las páginas de prueba en un entorno desplegado (staging), puedes
> reactivarlas con `ENABLE_DEV_PAGES=true`. **No lo hagas en producción real.**

---

### 🔴 Crítico — configúralo tú

#### 1. Cambiar la contraseña de administración

Si sigue siendo la de ejemplo, cámbiala. El panel te avisará con una alerta
roja mientras no lo hagas:

```bash
ADMIN_PASSWORD=una-contraseña-larga-y-única
```

#### 2. Guardar bien la clave de cifrado

`ENCRYPTION_KEY` protege todas tus claves de API. Si se pierde, tendrás que
volver a introducirlas todas. Si se filtra, quien la tenga puede descifrarlas.

- Guárdala en el gestor de secretos de tu proveedor de hosting
- Nunca la subas al repositorio
- Haz copia de seguridad en un sitio seguro

#### 3. HTTPS obligatorio

Los `appToken` y las claves viajan en las cabeceras. Sin HTTPS son legibles
por el camino.

---

### 🟡 Importante — configúralo en el panel

#### 4. Restringir orígenes

En `/admin` → app → **Seguridad** → *Orígenes permitidos*:

```
https://miapp.com, https://www.miapp.com
```

Evita que otra web use tu widget desde el navegador de un usuario. Las
llamadas de servidor a servidor no se ven afectadas (no envían `Origin`).

#### 5. Proteger los endpoints de tus herramientas

En **Seguridad** → *Secreto para herramientas* → **Generar** → **Guardar**.

El gateway lo enviará en la cabecera `x-tool-secret` al llamar a tus
herramientas. Compruébalo en tu API:

```ts
export async function POST(req: Request) {
  if (req.headers.get("x-tool-secret") !== process.env.TOOL_SECRET) {
    return new Response("No autorizado", { status: 401 });
  }
  // …
}
```

Copia el mismo valor en el `.env` de tu app como `TOOL_SECRET`.

#### 6. Ajustar el límite de peticiones

En **Seguridad** → *Límite de mensajes por minuto*. Por defecto **30 por app**.
Los eventos proactivos tienen un cupo cuatro veces mayor, porque el filtro de
reglas descarta la mayoría sin costo.

Ponlo a 0 solo si tienes otro control de tráfico por delante.

#### 7. Desactivar el contador de tokens

En producción, déjalo apagado: guarda un registro por cada mensaje y la tabla
crece sin parar.

---

## Cambiar a PostgreSQL

SQLite está bien para desarrollo, no para producción.

**1.** En `prisma/schema.prisma`:

```prisma
datasource db {
  provider = "postgresql"   // antes: "sqlite"
  url      = env("DATABASE_URL")
}
```

**2.** En el `.env`:

```bash
DATABASE_URL="postgresql://usuario:clave@servidor:5432/agente_ia"
```

**3.** Crear las tablas:

```bash
npm run db:push
```

> Los datos de SQLite **no** se migran solos. Como suele haber pocas apps, lo
> más simple es volver a crearlas en el panel y pegar las claves de nuevo.

---

## Despliegue con Docker

Ejemplo de `Dockerfile`:

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package*.json ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

FROM base AS run
ENV NODE_ENV=production
COPY --from=build /app/.next ./.next
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/docs ./docs
EXPOSE 3000
CMD ["npm", "run", "start"]
```

Variables de entorno necesarias en el contenedor:

| Variable | Ejemplo |
|----------|---------|
| `DATABASE_URL` | `postgresql://…` |
| `ENCRYPTION_KEY` | (32 bytes en base64) |
| `ADMIN_PASSWORD` | (tu contraseña) |

> ⚠️ Copia también la carpeta `docs` — el panel la lee para mostrar esta
> documentación.

### El esquema se aplica solo

`npm run start` ejecuta `prisma db push` antes de levantar el servidor, así
que cada despliegue deja la base al día sin tener que entrar a la máquina.

Esto importa porque el proyecto no usa migraciones versionadas: si el código
espera una columna que la base no tiene, Prisma falla al leer la tabla entera.
Con `AdminSettings` eso rompe el propio login, no solo la pantalla nueva.

Dos cosas que conviene saber:

- **Ante un cambio destructivo, `db push` se niega y sale con error**, así que
  el contenedor no arranca en vez de borrarte datos en silencio. Es a
  propósito: si eso pasa, revisa el cambio de esquema a mano.
- El `node_modules` que copia el Dockerfile viene de `npm ci` completo, así que
  el CLI de Prisma está disponible en tiempo de arranque. Si algún día pasas a
  `npm ci --omit=dev`, mueve `prisma` a `dependencies` o el arranque fallará.

Si necesitas arrancar sin tocar la base (por ejemplo, para depurar), está
`npm run start:sin-esquema`.

---

## Una instancia por cliente

El diseño previsto es **un gateway por cliente o proyecto**. Ventajas:

- Aislamiento real: un problema en un cliente no afecta a otro
- Facturación separada
- El canal de sugerencias en memoria funciona sin infraestructura extra

Si necesitaras varias instancias del **mismo** gateway en paralelo, hay que
cambiar el canal de sugerencias (`src/lib/bus.ts`) por uno compartido tipo
Redis: hoy cada instancia solo conoce sus propias conexiones.

---

## Qué vigilar en marcha

| Qué | Cómo |
|-----|------|
| **Gasto** | Panel de OpenAI/Anthropic. Pon alertas de presupuesto |
| **Errores del modelo** | Registros del servidor: claves caducadas, límites |
| **Sugerencias proactivas** | El campo `outcome` de la respuesta a los eventos |
| **Tamaño de la base** | Las tablas de eventos y consumo crecen |

**Limpieza periódica recomendada:**

```sql
DELETE FROM AppEvent  WHERE createdAt < date('now', '-30 days');
DELETE FROM UsageLog  WHERE createdAt < date('now', '-90 days');
```

---

## Checklist final

Antes de abrir a usuarios reales:

- [ ] `ADMIN_PASSWORD` cambiada (el panel avisa si no)
- [ ] `ENCRYPTION_KEY` respaldada en sitio seguro
- [ ] `NODE_ENV=production` (apaga las páginas de prueba)
- [ ] `ENABLE_DEV_PAGES` **no** está puesto a `true`
- [ ] HTTPS activo
- [ ] PostgreSQL configurado
- [ ] Orígenes permitidos configurados por app
- [ ] Secreto de herramientas configurado y verificado en tu API
- [ ] Límite de peticiones revisado
- [ ] Contador de tokens desactivado
- [ ] Alertas de gasto en el proveedor de IA
- [ ] Prompt de sistema revisado (que no prometa lo que no puede cumplir)

### Si usas roles y herramientas

- [ ] Herramientas registradas **en el panel del gateway desplegado** (su base
      de datos es otra: lo de local no viaja)
- [ ] Los `endpoint` apuntan a la URL pública de tu app, no a `localhost`
- [ ] **Permiso requerido** puesto en cada herramienta que no sea para todos
- [ ] Probado con un usuario de rol limitado: no ve lo que no debe
- [ ] Ver [roles y permisos](12-roles-y-permisos.md)

### Si usas los MCP integrados

- [ ] `GATEWAY_PUBLIC_URL` configurada (si no, los links de descarga salen rotos)
- [ ] `AGENT_FILES_DIR` en un **volumen persistente**, o asume que los archivos
      se pierden en cada despliegue
- [ ] Ver [archivos, Excel, Word y Google](13-mcps-integrados.md)

### Sigue pendiente

- **Escalado horizontal**: el bus de sugerencias y el límite de peticiones son
  en memoria; una instancia por cliente funciona, varias en paralelo no.

---

[← Volver al índice](README.md)
