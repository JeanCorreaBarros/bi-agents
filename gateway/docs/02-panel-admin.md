# 2. Panel de administración

[← Volver al índice](README.md)

Todo se configura desde `http://localhost:3000/admin`, protegido con contraseña.

---

## Cómo está organizado

```
┌──────────────┬────────────────────────────────────────┐
│  BARRA        │  Nombre del agente        [Tu perfil ▾] │
│  LATERAL      ├────────────────────────────────────────┤
│               │                                         │
│  Tus agentes: │      ╭─────────────────────────╮       │
│   • Ventas    │      │   indicadores   ORBE    │       │
│   • Soporte   │      │        y su animación   │       │
│   • Planos    │      ╰─────────────────────────╯       │
│               │                                         │
│  + Nuevo      │      [ Paneles de configuración ]       │
│  📖 Docs      │                                         │
└──────────────┴────────────────────────────────────────┘
```

- **Barra lateral** — todos tus agentes. Haz clic en uno para abrirlo.
- **Escenario** — el orbe del agente animado, rodeado de sus indicadores.
- **Paneles** — todos los ajustes, agrupados por tema.

---

## Crear un agente

Botón **+ Nuevo agente** en la barra lateral. Pide cuatro datos:

| Campo | Qué es | Ejemplo |
|-------|--------|---------|
| **Slug** | Identificador corto e interno | `planimetria` |
| **Nombre** | El que ve el usuario en el chat | `Asistente de Planos` |
| **Proveedor** | Qué IA usa | `anthropic (Claude)` |
| **Modelo** | Qué modelo concreto | `claude-sonnet-5` |

> El **slug** no se puede cambiar después. El **nombre** sí.

---

## El escenario: tu agente en vivo

En el centro está el **orbe**: el rostro del asistente. Es una esfera del color
que elijas, con ojos que **siguen el puntero del ratón**, parpadean solos y
cambian de expresión.

Debajo hay botones para **probar cada expresión** sin salir del panel:
*Reposo, Piensa, Habla, Feliz, Duerme, Come, Estudia*.

A los lados, los indicadores del agente:

| Indicador | Qué muestra |
|-----------|-------------|
| **Estado** | Si tiene clave configurada y puede responder |
| **Modelo / Proveedor** | Qué IA está usando |
| **Tokens usados** | Consumo acumulado y su **costo estimado en dólares** |
| **Herramientas** | Cuántas tiene configuradas |
| **Proactividad** | Si está activa y cuántas reglas tiene |

---

## Panel: Identidad y comportamiento

### Nombre

El título que ve el usuario en la cabecera del chat.

### Proveedor y Modelo

Cambiar de una IA a otra es solo cambiar aquí — no hay que tocar código.

Los modelos se muestran en **tarjetas con su precio** por millón de tokens
(entrada / salida), y el más económico lleva la etiqueta *más barato*. Así
eliges sabiendo lo que cuesta.

**OpenAI** — del más barato al más caro:

| Modelo | Entrada | Salida | Para qué |
|--------|--------:|-------:|----------|
| GPT-5 Nano | $0.05 | $0.40 | Tareas simples, respuestas cortas |
| GPT-5 Mini | $0.25 | $2.00 | Equilibrio para uso general |
| GPT-5 | $1.25 | $10.00 | Tareas complejas |
| GPT-4o | $2.50 | $10.00 | Generación anterior |

**Anthropic (Claude)**:

| Modelo | Entrada | Salida | Para qué |
|--------|--------:|-------:|----------|
| Claude Haiku 4.5 | $1.00 | $5.00 | El más rápido y barato de Claude |
| Claude Sonnet 5 | $3.00 | $15.00 | Equilibrio recomendado |
| Claude Opus 5 | $5.00 | $25.00 | Máxima calidad |

También puedes escribir el identificador de **cualquier otro modelo** en el
campo de abajo.

> 💰 **Diferencias reales:** GPT-5 Nano cuesta unas **30 veces menos** que
> GPT-4o. Si tu asistente hace tareas sencillas, el ahorro es enorme.

> ⚠️ Precios orientativos (julio 2026); los proveedores los cambian.
> Contrástalos antes de decidir por costo.

> ⚠️ El modelo debe existir en el proveedor elegido. Un modelo de Claude con
> proveedor OpenAI dará error al chatear.

### Temperatura (0 – 1)

Cuánta variedad tienen las respuestas.

| Valor | Comportamiento | Úsalo para |
|-------|----------------|------------|
| `0 – 0.3` | Preciso, consistente | Datos técnicos, cálculos, soporte |
| `0.4 – 0.7` | Equilibrado | La mayoría de casos |
| `0.8 – 1` | Creativo, variado | Redacción, ideas, marketing |

### Prompt de sistema

**La opción más importante.** Define quién es el asistente y cómo habla.

**Ejemplo malo** (demasiado vago):
```
Eres un asistente útil.
```

**Ejemplo bueno** (específico y accionable):
```
Eres el asistente de una tienda de material de construcción.

Ayudas con: consultas de productos, estado de pedidos, y dudas sobre
materiales y sus usos.

Reglas:
- Responde en 2-3 frases. Sé directo.
- Si no tienes el dato exacto de un pedido, dilo y ofrece consultar.
- Nunca inventes precios ni plazos de entrega.
- Trata al cliente de "usted".
```

**Qué conviene incluir:** rol · alcance · tono · límites.

> Este panel se guarda con su botón **Guardar**.

---

## Panel: Apariencia

### Color del orbe

El color principal: el orbe, las burbujas del usuario, los botones.

**Consejo:** usa el color de marca de esa aplicación, así el chat parece parte
de ella y no un añadido.

> 🛡️ Si eliges un color demasiado claro (por ejemplo blanco), el widget lo
> detecta y usa uno más oscuro — si no, el botón sería invisible.

Hay **10 colores listos** para elegir con un clic, y un selector a medida si
quieres uno exacto de tu marca.

En la barra lateral, cada agente aparece con **su propio orbe en su color**,
así los distingues de un vistazo.

---

## Panel: Vida del orbe

Cada cierto tiempo (entre 25 y 60 segundos), si **nadie está usando el chat**,
el orbe hace algo por su cuenta. Da sensación de que hay alguien ahí.

| Animación | Qué hace |
|-----------|----------|
| **Dormir** | Cierra los ojos, respira hondo y le salen zZz |
| **Comer** | Mastica con ojitos contentos |
| **Hablar solo** | Mueve la boca como si charlara |
| **Estudiar** | Mira hacia abajo, se concentra y le brillan ideas |

Actívalas de una en una. Si el usuario abre el chat o el agente está
respondiendo, se interrumpen: lo que está pasando siempre manda.

> Por defecto vienen activas *Dormir* y *Estudiar*. Respeta la preferencia del
> sistema de **movimiento reducido**.

---

## Panel: Clave de API

Pega la clave del proveedor y pulsa **Guardar**.

- OpenAI → empieza por `sk-...`
- Anthropic → empieza por `sk-ant-...`

**Seguridad:** se cifra (AES-256-GCM) antes de guardarse, nunca se muestra en
pantalla ni llega al navegador, y no aparece en los registros.

> 💡 Cada agente puede tener su propia clave. Útil si facturas por cliente o
> quieres límites de gasto separados.

---

## Panel: Capacidades

Qué puede hacer el usuario dentro del chat. Ambas **desactivadas por defecto**.

### Adjuntar imágenes (visión)

Permite enviar fotos. Aparece en el menú **+** del chat.

**Ejemplos:** un plano con un problema · una foto de un producto · la captura
de un error.

> ⚠️ Requiere un modelo con visión (`claude-sonnet-5`, `gpt-4o`…). Las imágenes
> consumen bastantes más tokens que el texto.

> 🛡️ Si lo desactivas, el servidor **descarta** cualquier imagen que llegue,
> aunque intenten saltarse la interfaz.

### Dictado por voz

El usuario habla y el texto aparece escrito. Usa el reconocimiento del propio
navegador — **no cuesta nada extra**. Útil en móvil, obra, almacén o taller.

---

## Panel: Proactividad

Que el asistente **recomiende solo**, sin que le pregunten.

| Opción | Qué hace |
|--------|----------|
| **Recomendaciones proactivas** | Interruptor general |
| **Espera mínima** | Segundos entre sugerencias del mismo tipo |
| **Reglas** | Qué eventos merecen una recomendación |

👉 Explicado a fondo en **[5. Proactividad](05-proactividad.md)**

---

## Panel: Herramientas

Permite que el agente **consulte datos reales** de tu aplicación.

👉 Explicado a fondo en **[4. Herramientas](04-herramientas.md)**

---

## Panel: Seguridad

### Orígenes permitidos

Desde qué dominios se acepta el widget, separados por coma:

```
https://miapp.com, https://www.miapp.com
```

**Vacío = sin restricción.** Las llamadas de servidor a servidor no se ven
afectadas (no envían cabecera de origen); ahí la protección es el `appToken`.

### Mensajes por minuto

Cuántos mensajes acepta ese agente por minuto. **Por defecto 30.** Protege tu
factura si algo entra en bucle.

| Valor | Cuándo |
|-------|--------|
| `10 – 30` | Uso normal de una persona |
| `60 – 100` | Muchos usuarios simultáneos |
| `0` | Sin límite — solo con otro control por delante |

### Secreto para herramientas

**Generar** → **Guardar**. El gateway lo envía en la cabecera
`x-tool-secret` al llamar a tus herramientas, para que tu API compruebe que la
llamada viene de aquí. Cópialo también en el `.env` de tu app.

---

## Panel: Desarrollo

### Contador de tokens

Registra el consumo de cada consulta y lo muestra en los indicadores, con
actualización en vivo.

**Para qué:** estimar costos · comparar modelos · detectar prompts demasiado
largos.

> Desactívalo en producción: guarda un registro por cada mensaje.

### appToken

El token secreto del agente, necesario para integrar el widget.

👉 **[3. Integrar el widget](03-integrar-widget.md)**

> 🔒 Trátalo como una contraseña. Va siempre en el servidor.

---

## Tu perfil (arriba a la derecha)

Haz clic en tu nombre para abrir el menú:

- **Editar perfil y contraseña**
- **Documentación**
- **Cerrar sesión**

### Cambiar la contraseña

En *Editar perfil y contraseña* puedes poner tu nombre, un correo y cambiar la
contraseña de acceso.

**Cómo funciona:** al principio la contraseña viene del archivo `.env`
(`ADMIN_PASSWORD`). Cuando estableces una desde aquí, pasa a guardarse
**cifrada en la base de datos** y la del `.env` deja de servir.

> 🔒 Aunque ya tengas la sesión abierta, hay que escribir la **contraseña
> actual** para cambiarla. Así una sesión olvidada en un ordenador ajeno no
> basta para secuestrar la cuenta.
>
> Al cambiarla, **las demás sesiones se cierran** automáticamente.

---

## Eliminar un agente

Panel **Zona peligrosa** → *Eliminar app*. Pide confirmación.

> ⚠️ Borra también su clave, herramientas y reglas. **No se puede deshacer.**

---

## Siguiente paso

👉 **[3. Integrar el widget](03-integrar-widget.md)**
