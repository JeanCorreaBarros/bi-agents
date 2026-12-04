# 11 · Desplegar en Easypanel

Guía paso a paso. Al terminar tendrás el gateway corriendo con su propia base
de datos PostgreSQL y un dominio con HTTPS.

Tiempo aproximado: **20 minutos**.

---

## Antes de empezar

Necesitas tres cosas a mano:

1. El repositorio en GitHub (ya está: `agentsIApp`).
2. Tu **`ENCRYPTION_KEY`**, la misma que usas en local. Sácala con:

   ```bash
   grep ENCRYPTION_KEY gateway/.env
   ```

   > ⚠️ **Guárdala en tu gestor de contraseñas antes de seguir.** No está en el
   > repositorio. Si la pierdes, las claves de OpenAI/Anthropic guardadas
   > quedan ilegibles y hay que volver a pegarlas.

3. Una contraseña nueva y larga para el panel.

---

## Paso 1 · Crear el proyecto

En Easypanel: **Create Project** → nómbralo `agentes-ia`.

Todo lo demás vivirá dentro de este proyecto, que además les da una red
interna común.

---

## Paso 2 · La base de datos

Dentro del proyecto: **+ Service** → **Postgres**.

| Campo | Valor |
|---|---|
| Service name | `db` |
| Version | 16 |

Créalo y espera a que quede en verde.

Entra al servicio → pestaña **Credentials**. Verás algo así:

```
postgresql://postgres:UNA_CLAVE_LARGA@db:5432/postgres
```

**Cópiala entera.** Fíjate en que el host es `db` — el nombre del servicio, no
una IP ni un dominio. Easypanel lo resuelve en su red interna, así que la base
de datos **no queda expuesta a internet**.

---

## Paso 3 · El gateway

**+ Service** → **App**.

| Campo | Valor |
|---|---|
| Service name | `gateway` |

### Source

| Campo | Valor |
|---|---|
| Type | GitHub |
| Repository | `JeanCorreaBarros/agentsIApp` |
| Branch | `main` |
| **Build path** | `/gateway` |

> El **Build path** es el paso donde más gente se equivoca. El `Dockerfile`
> está dentro de la carpeta `gateway/`, no en la raíz del repositorio. Si lo
> dejas en `/`, la construcción falla diciendo que no encuentra el Dockerfile.

### Build

| Campo | Valor |
|---|---|
| Method | **Dockerfile** |
| Dockerfile path | `Dockerfile` |

---

## Paso 4 · Variables de entorno

Pestaña **Environment** del servicio `gateway`:

```
DATABASE_URL=postgresql://postgres:TU_CLAVE@db:5432/postgres
ENCRYPTION_KEY=tu-clave-maestra-en-base64
ADMIN_PASSWORD=una-contraseña-larga-y-tuya
ENABLE_DEV_PAGES=0
NODE_ENV=production
MASTER_USER=tu-usuario-de-plataforma
MASTER_PASSWORD=una-contraseña-de-al-menos-12-caracteres
```

Tres avisos que importan:

- **`DATABASE_URL`** — la que copiaste en el paso 2, con host `db`.
- **`ENCRYPTION_KEY`** — exactamente la misma que en local. Con otra distinta,
  las claves de proveedor guardadas no se pueden descifrar.
- **`ENABLE_DEV_PAGES=0`** — deja apagada la página `/demo`, que permite
  chatear con tus agentes sin `appToken`.
- **`MASTER_USER` / `MASTER_PASSWORD`** — tu acceso a `/master`, el panel de
  plataforma (empresas, planes, consumo y facturación). Va aparte de las
  cuentas de empresa; sin estas variables `/master` queda cerrado.

### Multiempresa

No hay registro público: en la web se ofrece "Solicitar acceso" por WhatsApp y
las empresas nuevas las da de alta el master en `/master` → **Empresas** →
**+ Nueva empresa** (con su propietario y su plan, o prueba gratis). Todas comparten la base de datos, pero cada usuario y cada
agente llevan su empresa y el panel filtra SIEMPRE por ella: una empresa no ve
ni toca nada de otra (`npm run test:multiempresa` lo comprueba). Lo que existía
antes pasa a la empresa **principal** (la tuya), que entra con `ADMIN_PASSWORD`
mientras no tenga usuarios.

---

## Paso 5 · Puerto y dominio

Pestaña **Domains** → **Add Domain**.

| Campo | Valor |
|---|---|
| Host | `agentes.tudominio.com` |
| Port | **3000** |
| HTTPS | activado |

Apunta ese subdominio a la IP de tu servidor en tu proveedor de DNS. Easypanel
saca el certificado solo.

---

## Paso 6 · Desplegar

Botón **Deploy**.

Mira los **Logs**. La primera construcción tarda unos minutos. Cuando termine
debes ver:

```
[gateway] aplicando esquema a la base de datos…
Your database is now in sync with your Prisma schema.
[gateway] arrancando en el puerto 3000
✓ Ready in 925ms
```

El gateway **crea las tablas solo** al arrancar. No tienes que ejecutar nada a
mano.

> Si el contenedor se reinicia en bucle, casi siempre es el `DATABASE_URL`. El
> arranque está hecho para **morir si la base no responde**, en vez de
> levantarse contra un esquema viejo y dar errores raros después.

---

## Paso 7 · Entrar

Abre `https://agentes.tudominio.com/admin` y entra con tu `ADMIN_PASSWORD`.

Verás el panel vacío: es una base de datos nueva.

---

## Paso 8 · Llevarte tus datos (opcional)

Si quieres conservar los agentes que ya tenías en local:

**En tu equipo**, genera el respaldo:

```bash
cd gateway
npm run datos:exportar
```

Sube el `backup-datos.json` que aparece — desde la pestaña **Files** o con
`scp` — a `/app/backup-datos.json` dentro del contenedor.

Luego, en la **consola** del servicio:

```bash
npm run datos:importar
```

Verás cuántas filas entró de cada tabla. Comprueba después que tus agentes
siguen teniendo su clave, entrando a cada uno en el panel.

> Si prefieres empezar limpio, sáltate este paso y crea los agentes desde el
> panel. Es igual de válido.

---

## Paso 9 · Asegurarlo

Antes de dar la dirección a nadie:

- [ ] **Cambia la contraseña** desde el propio panel (menú de perfil). A partir
      de ahí manda la de la base de datos y `ADMIN_PASSWORD` deja de usarse.
- [ ] **Orígenes permitidos** en cada agente: pon el dominio de la app que lo
      va a usar. Sin esto, cualquier web podría llamar a tu gateway.
- [ ] **Límite por minuto** en cada agente, para que un bucle en tu app no te
      dispare la factura.
- [ ] **Contador de tokens apagado** en producción (tarjeta *Desarrollo*).
- [ ] **Secreto de herramientas** puesto, si usas herramientas REST.

La lista completa está en [Producción](07-produccion.md).

---

## Paso 10 · Conectar tus apps

En cada aplicación tuya:

1. Copia el `appToken` del agente (tarjeta *Desarrollo* del panel).
2. Guárdalo como variable de entorno **en el servidor** de esa app.
3. Crea el proxy y mete el widget — ver
   [Integrar el widget](03-integrar-widget.md) y, para el historial por
   usuario, [Historial](10-historial.md).

---

## Actualizaciones

Cada `git push` a `main` → botón **Deploy** en Easypanel. Si cambiaste el
modelo de datos, el arranque aplica el esquema solo.

Para que se despliegue sin tocar nada, activa **Auto Deploy** en la pestaña
*Source* y añade el webhook en GitHub.

---

## Si algo falla

| Síntoma | Causa casi segura |
|---|---|
| `Dockerfile not found` | El **Build path** no es `/gateway` |
| Reinicios en bucle | `DATABASE_URL` mal, o el host no es `db` |
| `Can't reach database server` | El servicio Postgres no está levantado |
| Entra al panel pero no hay agentes | Base nueva: es normal, ver paso 8 |
| Los agentes están pero "sin clave" | La `ENCRYPTION_KEY` no es la misma |
| El chat responde "no está bien configurado" | Falta la clave del proveedor, o el modelo no existe para esa cuenta |

Para lo último, mira los logs: cada fallo del proveedor queda registrado con su
causa (`chat_fallo`, con el tipo y el detalle). Ver
[Moderación y logs](09-endurecimiento.md).
