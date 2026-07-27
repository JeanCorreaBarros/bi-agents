# 9 · Moderación, respaldo y logs

Todo lo de esta guía es para cuando algo sale mal: contenido que no quieres,
el proveedor caído, o tener que averiguar qué pasó ayer a las 3 de la tarde.

---

## Moderación

Tres filtros, del más barato al más caro. Están en la tarjeta
**Moderación y respaldo**.

### 1 · Longitud máxima

Corta los mensajes enormes **antes** de mandarlos al modelo. Alguien que pega
un PDF entero en el chat te cuesta dinero real.

Por defecto **4000 caracteres**. Ponlo en `0` para no limitar.

### 2 · Términos bloqueados

Uno por línea. Sirve para lo que tú decidas: nombres de la competencia, temas
que no quieres tocar, lo que sea.

Se aplica **en la pregunta y en la respuesta**, y busca **palabras enteras**:

```
ano
```

bloquea *"ano"* pero **no** *"planos"*, *"anomalía"* ni *"gusano"*. Esto no es
un detalle menor — en una app de planimetría, un filtro por subcadena habría
bloqueado media aplicación.

### 3 · Filtro de contenido dañino

Usa la **API de moderación de OpenAI**, que es **gratuita**. Detecta violencia,
odio, contenido sexual, autolesiones, etc.

> Funciona aunque tu agente hable con **Claude**. Solo necesita que la app
> tenga una clave de OpenAI guardada; no gasta tokens ni cuesta nada.

### El detalle importante de filtrar la salida

No se puede quitar algo que **ya salió por el cable**. Por eso, cuando tienes
un filtro de salida activo (lista de términos o filtro de contenido), la
respuesta **se muestra completa de golpe** en vez de escribirse poco a poco.

Se pierde el efecto de escritura, pero el filtro sirve de algo. Sin filtros de
salida, el chat transmite como siempre.

---

## Si el proveedor falla

Cuando OpenAI o Anthropic se caen o te cortan por cuota, el agente puede
**responder con el otro proveedor** en vez de dejar al usuario tirado.

Actívalo en la misma tarjeta. Necesitas tener guardada la clave de los dos
proveedores.

### Cuándo entra el respaldo

| Qué pasó | ¿Entra el respaldo? |
|---|---|
| Proveedor caído (5xx) | ✅ Sí |
| Cuota agotada o rate limit (429) | ✅ Sí |
| No responde (timeout) | ✅ Sí |
| Clave mal puesta (401) | ❌ No — fallaría igual |
| Modelo que no existe (404) | ❌ No — es configuración |
| Petición inválida (400) | ❌ No — fallaría igual |

Cambiar de proveedor solo tiene sentido si el problema **es del proveedor**. Si
tu clave está mal, el respaldo no arregla nada y solo retrasa el aviso.

### Y si falla a mitad de frase

El respaldo solo entra **antes de escribir nada**. Si el proveedor se cae
cuando ya iba por *"Tu pedido va…"*, no se pega la respuesta de otro modelo
detrás: se conserva lo escrito y se añade un aviso. Una respuesta con dos
mitades de dos modelos distintos es peor que un error honesto.

---

## Qué ve el usuario cuando algo falla

Nunca el error crudo del proveedor — puede llevar trozos del prompt o datos de
tu cuenta. Se traduce a algo entendible:

| Problema | Lo que lee el usuario |
|---|---|
| Cuota / demasiadas consultas | *"El asistente está recibiendo muchas consultas. Inténtalo en un momento."* |
| Proveedor caído | *"El servicio de IA no está disponible en este momento."* |
| Clave o modelo mal | *"El asistente no está bien configurado. Avisa al administrador."* |
| Tardó demasiado | *"El asistente tardó demasiado en responder."* |

El detalle técnico completo va al log del servidor.

---

## Logs

Una línea **JSON por evento**, a la salida estándar. Cualquier recolector
(Easypanel, Docker, Loki…) los lee sin configurar nada:

```json
{"ts":"2026-07-27T15:04:11.023Z","nivel":"info","evento":"chat_ok",
 "traza":"k3n8fq2p","app":"ecommerce","proveedor":"openai",
 "modelo":"gpt-5-nano","tokens":412,"ms":1840}
```

El campo `traza` une todas las líneas de una misma petición. No identifica al
usuario ni a la sesión.

### Eventos que se registran

| Evento | Cuándo |
|---|---|
| `chat_ok` | Respuesta completada, con tokens y duración |
| `chat_fallo` | Falló un proveedor; dice si había respaldo |
| `entrada_bloqueada` | La moderación paró una pregunta |
| `salida_bloqueada` | La moderación paró una respuesta |
| `mcp_sin_respuesta` | Un servidor MCP no contestó |
| `respaldo_sin_clave` | Hay respaldo configurado pero sin clave |
| `evento` | Evento recibido y qué se hizo con él |
| `moderacion_error` | La API de moderación falló (se deja pasar) |

### Lo que NUNCA se registra

Ni mensajes, ni respuestas, ni prompts de sistema, ni claves, ni tokens de app,
ni el contexto que manda tu aplicación.

Y no depende de que nos acordemos: el logger **recorta esos campos** aunque
alguien los pase por error. Si pasas `message`, en el log sale `"[omitido]"`.

---

## Tests

```bash
npm test
```

Corre las tres suites. **Sin red, sin claves y sin levantar el servidor**, así
que puedes correrlas cuando quieras sin gastar un céntimo:

| Suite | Qué cubre |
|---|---|
| `test:mcp` | Cliente MCP contra servidores HTTP reales, en JSON y SSE |
| `test:f6` | Errores del proveedor, logs, moderación, respaldo |
| `test:config` | Orígenes, límites, cifrado, modelos, herramientas |

Los fallos del proveedor se simulan con las clases de error reales del SDK, y
los servidores MCP con servidores HTTP de verdad en puertos libres.
