# 5. Proactividad

[← Volver al índice](README.md)

Que el asistente **recomiende solo**, sin que el usuario le pregunte nada.

---

## La idea

Tu aplicación sabe cosas que el usuario no ha notado:

- En planimetría: acaba de dibujar un muro que cruza una tubería
- En e-commerce: lleva 15 minutos con el carrito parado
- En analítica: las ventas cayeron un 30% esta semana

La proactividad permite que tu app **avise al gateway**, y que el agente
decida si vale la pena decirle algo al usuario — y qué exactamente.

**Resultado:** aparece una burbuja en el chat, marcada como *✦ Sugerencia*, sin
que el usuario haya escrito nada.

Y si tiene el **chat cerrado**, el mensaje asoma en una nubecita sobre el botón
—como si el asistente le diera un toque en el hombro— sin que tenga que abrir
nada. Al tocarla se abre el chat; con la **×** se descarta. Se retira sola a
los 20 segundos, dejando el contador rojo en el botón.

---

## Cómo funciona (dos filtros)

```
Tu app avisa de un evento
        ↓
┌───────────────────────────┐
│ FILTRO 1 (gratis)          │  ¿Hay una regla activa para este evento?
│ reglas + espera mínima     │  ¿Pasó la espera desde la última sugerencia?
└───────────────────────────┘
        ↓ solo si pasa
┌───────────────────────────┐
│ FILTRO 2 (consume tokens)  │  El agente lee el evento y decide:
│ el modelo decide           │  ¿amerita? → redacta / no → descarta
└───────────────────────────┘
        ↓ solo si amerita
   Aparece en el chat del usuario
```

**Por qué dos filtros:** el primero es gratis e instantáneo. Así el modelo
(que cuesta dinero) solo se consulta cuando el evento realmente puede
importar. Puedes mandar miles de eventos sin gastar nada si no coinciden con
ninguna regla.

---

## Configuración

En `/admin` → despliega la app → **Proactividad**.

### 1. Activar

Interruptor **Recomendaciones proactivas**. Desactivado, los eventos se
registran pero no generan nada.

### 2. Espera mínima (cooldown)

Segundos que deben pasar antes de volver a sugerir algo **del mismo tipo de
evento**. Evita agobiar al usuario.

| Valor | Cuándo |
|-------|--------|
| `0 – 60s` | Eventos críticos y poco frecuentes |
| `120s` (por defecto) | Uso general |
| `300s+` | Eventos que se repiten mucho |

**Ejemplo:** si el usuario mueve un muro 20 veces seguidas, tu app manda 20
eventos, pero solo se genera **una** sugerencia.

### 3. Reglas

Cada regla dice: *"cuando llegue este evento, evalúa esto"*.

| Campo | Qué es |
|-------|--------|
| **Tipo de evento** | El identificador que envía tu app |
| **Qué debe evaluar** | El criterio para decidir si recomendar |

---

## Escribir buenas reglas

El criterio es lo que el agente lee para decidir. Debe indicar **cuándo sí** y
qué recomendar.

❌ **Mal** — demasiado vago (sugerirá casi siempre):
```
Avisa al usuario sobre el carrito.
```

✅ **Bien** — criterio claro:
```
Si el carrito lleva más de 10 minutos sin actividad y supera los $50,
ofrece ayuda para completar la compra y menciona el envío gratis a
partir de $75 si está cerca de ese monto. Si el carrito es de menos de
$20, no digas nada.
```

Fíjate que incluye **cuándo NO** hacerlo. El agente puede decidir descartar el
evento — eso es bueno, evita interrumpir sin motivo.

---

## Enviar eventos desde tu app

Desde el **servidor** de tu aplicación:

```ts
await fetch(`${process.env.AGENT_GATEWAY_URL}/api/events`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-app-token": process.env.AGENT_APP_TOKEN!,
  },
  body: JSON.stringify({
    type: "carrito_abandonado",
    payload: {
      total: 84.50,
      articulos: 3,
      minutosInactivo: 12,
    },
    sessionKey: usuario.id,
  }),
});
```

| Campo | Obligatorio | Qué es |
|-------|-------------|--------|
| `type` | Sí | Debe coincidir con el *Tipo de evento* de una regla |
| `payload` | No | Los datos del evento; el agente los lee para decidir |
| `sessionKey` | No | A qué usuario avisar. Sin esto, va a todos los chats abiertos |

> 🔒 **Siempre desde el servidor**, nunca desde el navegador: lleva el
> `appToken`.

### La respuesta te dice qué pasó

```json
{ "outcome": "sugerido", "message": "…", "delivered": 1 }
```

| `outcome` | Significa |
|-----------|-----------|
| `sugerido` | Se generó y se entregó ✅ |
| `descartado` | El agente decidió que no ameritaba |
| `sin_regla` | No hay regla activa para ese evento (o la proactividad está apagada) |
| `cooldown` | Se sugirió algo de ese tipo hace muy poco |
| `error` | Falta la clave de API o falló el modelo |

Muy útil para depurar: si no ves la sugerencia, este campo te dice por qué.

---

## Dirigir la sugerencia al usuario correcto

Para que cada quien reciba lo suyo, el `sessionKey` del evento debe coincidir
con el del widget:

**En el widget:**
```tsx
<AgentChat sessionKey={usuario.id} />
```

**En el evento:**
```ts
body: JSON.stringify({ type: "...", sessionKey: usuario.id })
```

Si omites `sessionKey` en el evento, la sugerencia llega a **todos** los chats
abiertos de esa app — útil para avisos generales ("mantenimiento en 10
minutos"), peligroso para datos personales.

---

## Probarlo sin escribir código

La página `/demo` trae un **simulador de eventos**:

1. Configura la app en `/admin`: activa proactividad y crea una regla
2. Ve a `/demo` y abre el chat
3. En *Simular un evento*, escribe el tipo y el payload
4. **Disparar evento**

Verás el resultado (`sugerido`, `descartado`…) y, si procede, la sugerencia
aparecerá sola en el chat.

---

## Ejemplo completo: carrito abandonado

**Regla en el panel:**

| Campo | Valor |
|-------|-------|
| Tipo de evento | `carrito_abandonado` |
| Qué debe evaluar | `Si el carrito lleva más de 10 minutos parado y supera $50, ofrece ayuda para completar la compra en una frase amable. Si es menos de $20 o lleva poco tiempo, no digas nada.` |
| Espera mínima | `300` segundos |

**En tu app** (por ejemplo en un cron cada 5 minutos):

```ts
const carritos = await db.carrito.findMany({
  where: { actualizado: { lt: hace10Minutos }, estado: "activo" },
});

for (const carrito of carritos) {
  await avisarAlAgente({
    type: "carrito_abandonado",
    payload: {
      total: carrito.total,
      articulos: carrito.items.length,
      minutosInactivo: minutosDesde(carrito.actualizado),
    },
    sessionKey: carrito.usuarioId,
  });
}
```

**Lo que ve el usuario:**

> ✦ **SUGERENCIA**
> Veo que tienes 3 artículos esperando por $84.50. ¿Te ayudo a terminar la
> compra? Con $75 o más el envío es gratis.

---

## Ideas por tipo de aplicación

**Planimetría / CAD**
| Evento | Criterio |
|--------|----------|
| `colision_detectada` | Si un elemento estructural cruza una instalación, avisa señalando cuáles |
| `medida_fuera_norma` | Si un ancho de puerta o pasillo incumple la normativa, indícalo |

**E-commerce**
| Evento | Criterio |
|--------|----------|
| `carrito_abandonado` | Ofrece ayuda si supera cierto monto |
| `producto_agotado` | Sugiere alternativas similares |
| `busqueda_sin_resultados` | Propone otros términos o categorías |

**Analítica / paneles**
| Evento | Criterio |
|--------|----------|
| `metrica_anomala` | Si la desviación supera el 20%, explica posibles causas |
| `informe_listo` | Resume los 2 hallazgos más relevantes |

---

## Consejos

**Empieza conservador.** Cooldown alto y criterios estrictos. Es mejor sugerir
de menos que molestar. Ya lo irás abriendo.

**Manda datos suficientes en el payload.** El agente solo sabe lo que le
mandas. Si el criterio menciona el monto, incluye el monto.

**Vigila el consumo.** Activa el contador de tokens (sección *Desarrollo*) los
primeros días para ver cuánto cuesta.

**Revisa los `outcome`.** Si todo sale `descartado`, tu criterio es demasiado
estricto o el payload no trae los datos necesarios.

---

## Limitación técnica

El canal de entrega funciona **en memoria**: sirve para una instancia del
gateway, que es el modo previsto (una por cliente). Si algún día ejecutas
varias instancias en paralelo, habría que sustituirlo por un canal compartido
(Redis o similar), porque cada instancia solo conoce sus propias conexiones.

---

## Siguiente paso

👉 **[6. Referencia de API](06-api-referencia.md)** — todos los endpoints
