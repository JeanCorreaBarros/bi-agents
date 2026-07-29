# 13 · Archivos, Excel, Word y Google

El gateway trae cuatro servidores MCP **dentro de sí mismo**. No hay que
instalar nada ni montar servidores aparte: se dan de alta desde el catálogo del
panel y ya están.

---

## Darlos de alta

Panel → tu agente → **Servidores MCP** → *+ Añadir servidor MCP* → desplegable
**Catálogo** → elige uno → **Guardar**.

El nombre, la URL y el permiso sugerido se rellenan solos.

| Del catálogo | Qué hace | Pide credencial |
|---|---|---|
| **Archivos y carpetas** | Crea carpetas, guarda textos, lista lo guardado | No |
| **Excel (.xlsx)** | Genera hojas de cálculo reales | No |
| **Word (.docx)** | Genera documentos con títulos, párrafos y listas | No |
| **Google Sheets** | Lee y escribe en hojas de Google | Sí (cuenta de servicio) |

Todos aceptan **Permiso requerido**: así solo ciertos roles pueden usarlos
(ver [roles y permisos](12-roles-y-permisos.md)).

---

## Dónde quedan los archivos

> ⚠️ Se crean en la máquina donde corre el **gateway**, no en el equipo de quien
> conversa. Si el gateway está desplegado, se crean en ese servidor y se bajan
> por su link de descarga. Si el gateway corre en tu equipo, se crean en tu
> equipo.

**Cada agente tiene su propia carpeta.** Se configura en el panel → tu agente
→ **Seguridad** → *Carpeta de archivos de este agente*, con una ruta absoluta:

```
C:\Users\jeanc\Desktop\archivos-tienda
/data/archivos/tienda
```

Si la dejas vacía, el agente usa una carpeta propia dentro de la raíz común
(`<raíz>/<slug-del-agente>`). Así **dos agentes nunca se pisan los archivos**,
aunque no configures nada.

> Se exige ruta **absoluta**. Una relativa se crearía en un sitio inesperado
> del servidor sin avisar, así que el panel la rechaza.

Y una variable de entorno para los enlaces:

```bash
# Dirección pública del gateway: sin ella los links de descarga salen
# relativos y no se pueden abrir desde otra app.
GATEWAY_PUBLIC_URL=https://gateway.tu-dominio.com

# Raíz común, solo el punto de partida de los agentes que no tengan la suya
# (por defecto, <gateway>/archivos-agente)
AGENT_FILES_DIR=/data/archivos-agente
```

### Los enlaces van firmados

El link de descarga incluye una firma. Sin ella no se sirve el archivo, así que
no basta con adivinar un nombre (`informe.xlsx`) para bajarse el de otro. La
firma también ata el archivo a **su** agente: el enlace de uno no abre el
archivo del otro.

### En producción: usa un volumen

El disco de un contenedor **se borra en cada despliegue**. Si quieres que los
archivos sobrevivan, monta un volumen persistente (en Easypanel: *Mounts*) y
apunta ahí la carpeta del agente (o `AGENT_FILES_DIR`). Si solo los usas para
descargarlos en el momento, puedes dejarlo como está.

### Nada se sale de esa carpeta

Toda ruta se resuelve contra la carpeta del agente y se comprueba que quede
dentro. Un `../` o una ruta absoluta se rechazan, tanto al escribir como al
descargar — y eso incluye intentar llegar a la carpeta de **otro** agente.

---

## Google Sheets

Usa una **cuenta de servicio**: una identidad de Google que pertenece a tu
proyecto, no a una persona.

1. En [Google Cloud](https://console.cloud.google.com) → *IAM y administración*
   → *Cuentas de servicio* → **Crear**
2. Activa la **API de Google Sheets** en ese proyecto
3. En la cuenta creada → *Claves* → **Añadir clave** → JSON → se descarga un
   archivo
4. En el panel del gateway, al dar de alta *Google Sheets*, pega el contenido de
   ese archivo en el campo de autenticación, con este formato:

```
x-google-sa: {"type":"service_account","client_email":"...","private_key":"..."}
```

El JSON completo, en una sola línea. Se guarda **cifrado**, igual que las
claves de proveedor.

5. **Comparte cada documento** con el `client_email` de la cuenta (aparece en el
   JSON), como compartirías con una persona. Sin ese paso Google responde 403 y
   el agente te lo dirá tal cual.

### Qué sabe hacer

- `info_hoja_calculo` — título y pestañas de un documento
- `leer_hoja` — lee un rango (`Hoja1!A1:D50`)
- `agregar_filas` — añade filas al final

El `spreadsheetId` es el trozo largo de la URL del documento:
`docs.google.com/spreadsheets/d/`**`1a2b3c…`**`/edit`.

> Esto da acceso a lo que compartas con esa cuenta, no a todo tu Drive. Para
> entrar a la cuenta personal de cada usuario haría falta un flujo OAuth, que
> es otra cosa.

---

## Ejemplos de uso

Con las herramientas conectadas, el agente entiende peticiones así:

- *"Guárdame la lista de productos agotados en un Excel"* → consulta tu API,
  genera el `.xlsx` y devuelve el link
- *"Crea la carpeta informes/2026 y déjame ahí un resumen en markdown"*
- *"Lee la hoja Presupuesto del documento 1a2b3c y dime el total"*
- *"Añade una fila a la hoja Pedidos con estos datos"*

---

[← Volver al índice](README.md)
