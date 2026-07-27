# 1. Instalación y primeros pasos

[← Volver al índice](README.md)

---

## Requisitos

- **Node.js 18.18+** (recomendado 20 o superior)
- Una clave de API de **OpenAI** y/o **Anthropic** (Claude)

No necesitas instalar base de datos: en desarrollo usa **SQLite**, que es
simplemente un archivo.

---

## Instalación

Desde la carpeta `gateway/`:

```bash
npm install
```

---

## Configuración (.env)

El archivo `.env` guarda la configuración del servidor. Si no existe, cópialo
del ejemplo:

```bash
cp .env.example .env
```

Contenido:

```bash
# Base de datos. En desarrollo: un archivo local.
DATABASE_URL="file:./dev.db"

# Clave maestra para cifrar las API keys guardadas. 32 bytes en base64.
ENCRYPTION_KEY=...

# Contraseña para entrar al panel de administración.
ADMIN_PASSWORD=...
```

### Generar la clave de cifrado

Esta clave es la que protege tus API keys dentro de la base de datos:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Copia el resultado y pégalo en `ENCRYPTION_KEY`.

> ⚠️ **Si cambias `ENCRYPTION_KEY`, las claves ya guardadas dejan de poder
> descifrarse** y tendrás que volver a introducirlas. Guárdala en un lugar
> seguro.

### Contraseña del panel

Cambia `ADMIN_PASSWORD` por una contraseña tuya. Es la que te pedirá al entrar
a `/admin`.

---

## Preparar la base de datos

```bash
npm run db:push    # crea las tablas
npm run db:seed    # crea dos apps de ejemplo
```

El `seed` crea dos asistentes de muestra para que veas cómo funciona:

| Slug | Proveedor | Modelo |
|------|-----------|--------|
| `planimetria` | Anthropic | `claude-sonnet-5` |
| `ecommerce` | OpenAI | `gpt-4o` |

Puedes editarlos o borrarlos después desde el panel.

---

## Arrancar

```bash
npm run dev
```

Abre **http://localhost:3000**.

> Si el puerto 3000 está ocupado por otro proyecto tuyo, Next.js usará el 3001
> automáticamente. También puedes fijarlo:
> ```bash
> set PORT=3100&& npm run dev
> ```

---

## Las tres páginas

| Ruta | Quién entra | Para qué |
|------|-------------|----------|
| `/admin` | 🔒 Solo tú (contraseña) | Configurar todo |
| `/demo` | Pruebas | Ver el widget funcionando |
| `/` | Pruebas | Chat simple para probar |

> `/` y `/demo` son páginas de **desarrollo**. En producción tus usuarios solo
> verán el widget dentro de tu propia aplicación.

---

## Tu primer asistente en 3 pasos

### 1. Entra al panel

Ve a `http://localhost:3000/admin` e introduce tu `ADMIN_PASSWORD`.

### 2. Pega tu clave de API

Despliega una de las apps de ejemplo → sección **API key** → pega tu clave →
**Guardar key**.

- Si tu clave es de **OpenAI** (`sk-...`) → usa la app `ecommerce`
- Si es de **Anthropic** (`sk-ant-...`) → usa la app `planimetria`

La etiqueta cambiará de `sin key` a `configurada ✓`.

> Tu clave se cifra antes de guardarse. Nunca se muestra en pantalla ni queda
> en los registros.

### 3. Pruébalo

Ve a `http://localhost:3000/demo`, elige esa app y escribe un mensaje.
Debería responderte en streaming (palabra por palabra).

✅ Ya tienes tu primer asistente funcionando.

---

## Comandos disponibles

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Arranca en modo desarrollo |
| `npm run build` | Compila para producción |
| `npm run start` | Arranca la versión compilada |
| `npm run db:push` | Sincroniza la base de datos con el esquema |
| `npm run db:seed` | Crea las apps de ejemplo |
| `npm run set-key -- <slug> <proveedor> <clave>` | Guarda una clave desde la terminal |

El comando `set-key` es una alternativa al panel:

```bash
npm run set-key -- planimetria anthropic sk-ant-...
```

---

## Siguiente paso

👉 **[2. Panel de administración](02-panel-admin.md)** — qué hace cada opción
