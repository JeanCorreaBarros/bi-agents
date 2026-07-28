# Agente Orbe — app de escritorio

Tu agente viviendo en el escritorio: un orbe pequeño que flota siempre encima
de las ventanas. Un clic y se abre el chat.

No depende de ninguna web: habla con tu gateway por la API compatible con
OpenAI, la misma que usaría cualquier otra aplicación.

---

## Probarlo sin instalar

```bash
cd desktop
npm install
npm start
```

## Crear el instalador

```bash
npm run build:win   # Windows → dist/Agente Orbe Setup 1.0.0.exe
npm run build:mac   # macOS   → dist/Agente Orbe-1.0.0.dmg
```

> El instalador de macOS **hay que generarlo en un Mac**. Apple no permite
> empaquetar `.dmg` desde Windows.

---

## Primera vez que se abre

Se abre directamente en la configuración y pide dos cosas:

| | |
|---|---|
| **Dirección del gateway** | `https://agentes.tudominio.com` |
| **Clave de API** | `agk_...` |

La clave se crea en el panel del gateway → tarjeta **API para otras apps**.
Se guarda **solo en ese equipo**, en la carpeta de datos del usuario.

---

## Cómo se usa

- **Arrastrar el orbe** para ponerlo donde quieras. Recuerda el sitio.
- **Un clic** abre el chat, pegado al orbe.
- **Clic fuera** lo cierra.
- **Icono de la bandeja** para abrir el chat, esconder el orbe o salir.

El orbe está tenue en reposo y crece al pasar el ratón. Mientras el agente
piensa, se le pone una nubecita y se rasca la cabeza.

---

## Cómo está montado

```
main.js       Las dos ventanas, la bandeja y la configuración en disco
preload.js    El puente: lo ÚNICO que las ventanas pueden llamar
renderer/
  orbe.html   El orbe (CSS puro, sin librerías)
  orbe.js     Mirada, parpadeo y estado
  chat.html   El panel de chat y los ajustes
  chat.js     Conversación contra /v1/chat/completions, en streaming
```

Las ventanas corren **sin acceso a Node** (`contextIsolation`), así que un
fallo en el HTML no se convierte en acceso al disco del usuario.

---

## Firma del instalador

El `.exe` no va firmado, así que Windows mostrará un aviso de
"editor desconocido" la primera vez. Para quitarlo hace falta un certificado
de firma de código, que se compra aparte. Se instala igual pulsando
*Más información → Ejecutar de todas formas*.
