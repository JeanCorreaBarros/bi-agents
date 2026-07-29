# 12 · Roles, permisos y auditoría

Un mismo agente, distintas personas. El vendedor no debería poder pedirle el
informe de márgenes, y el jefe de bodega no debería ver los datos de clientes.
Esta guía explica cómo el agente sabe **quién** le habla y **qué** puede hacer
por esa persona.

---

## La idea en una frase

Tu app conoce a sus usuarios y sus permisos; el gateway los **aplica**.

```
Navegador          Tu app (servidor)                 Gateway
   │                      │                             │
   │──── mensaje ────────►│                             │
   │   (sin credenciales) │  calcula permisos del rol   │
   │                      │──── mensaje + cabeceras ───►│
   │                      │    x-app-token              │  filtra herramientas
   │                      │    x-user-key               │  informa al modelo
   │                      │    x-user-scopes            │  audita lo ejecutado
   │                      │    x-user-info              │
```

Las tres cabeceras de identidad las pone **el servidor de tu app**, nunca el
navegador. Si las pusiera el navegador, cualquiera abriría las herramientas de
desarrollo y se declararía administrador.

---

## Las cabeceras

| Cabecera | Qué lleva | Ejemplo |
|---|---|---|
| `x-user-key` | Quién es, para el historial | `user-8f3a91` |
| `x-user-scopes` | Qué puede hacer, separado por comas | `orders:view,products:edit` |
| `x-user-info` | Datos legibles para el modelo (JSON URI-encoded) | `{"nombre":"Ana","rol":"ADMIN"}` |

El scope `*` significa **acceso total**. Sin scopes, el usuario se trata como
usuario final: el agente no comparte información administrativa.

### Cómo se ven los scopes

Formato plano `recurso:acción`. Traduce tu sistema de permisos a esa forma:

```ts
// En el proxy de tu app, en el SERVIDOR
const permisos = await permisosDelUsuario(session.user.id);

const scopes = permisos.esAdminTotal
  ? ["*"]
  : Object.entries(permisos.porRecurso).flatMap(([recurso, p]) => [
      ...(p.ver      ? [`${recurso}:view`]   : []),
      ...(p.crear    ? [`${recurso}:create`] : []),
      ...(p.editar   ? [`${recurso}:edit`]   : []),
      ...(p.eliminar ? [`${recurso}:delete`] : []),
    ]);

const res = await fetch(`${GATEWAY}/api/chat`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-app-token": process.env.AGENT_APP_TOKEN!,
    "x-user-key": `user-${session.user.id}`,
    "x-user-scopes": scopes.join(","),
    "x-user-info": encodeURIComponent(JSON.stringify({
      nombre: session.user.name,
      rol: session.user.role,
    })),
  },
  body,
});
```

---

## Dos niveles de control

### 1. Blando — el modelo sabe con quién habla

El gateway añade al prompt una sección con la identidad y los permisos, **antes**
del contexto que manda el navegador:

```
[Quién habla — verificado por el servidor de la app]
{"nombre":"Ana","rol":"ADMIN"}
Permisos del usuario: products:view, products:edit.
Esta lista es EXHAUSTIVA: lo que no aparece, no lo tiene.
```

Así el agente puede negarse con criterio y explicar por qué. Pero es una
instrucción: un modelo pequeño puede resbalarse en los bordes. Por eso existe
el segundo nivel.

### 2. Duro — la herramienta no existe

Cada herramienta y cada servidor MCP puede exigir un **permiso requerido**
(campo en el panel, ej. `orders:view`).

Si el usuario no lo trae, esa herramienta **ni se le ofrece al modelo**. No hay
forma de invocar lo que no está en el menú, insista lo que insista el usuario.

> ⚠️ **Este es el control que importa.** El nivel blando cuida la conversación;
> el duro cuida los datos.

### 3. Y en tu API, otra vez

Al ejecutar una herramienta, el gateway reenvía `x-user-key` y `x-user-scopes`
a tu endpoint. **Vuelve a validar ahí**, contra tu base de datos:

```ts
export async function POST(req: Request) {
  if (req.headers.get("x-tool-secret") !== process.env.TOOL_SECRET) {
    return Response.json({ error: "no autorizado" }, { status: 401 });
  }

  // No te fíes ni del gateway: recalcula el permiso con TUS datos.
  const userId = (req.headers.get("x-user-key") ?? "").replace("user-", "");
  if (!(await puede(userId, "orders", "view"))) {
    return Response.json({ error: "sin permiso" }, { status: 403 });
  }

  const { args } = await req.json();
  // …
}
```

Tres capas: el secreto demuestra que viene del gateway, el filtrado evita que
la herramienta se ofrezca, y esta comprobación protege aunque las dos anteriores
fallaran.

---

## Auditoría

Panel → tu agente → tarjeta **Auditoría de herramientas**: las últimas 50
ejecuciones, con quién la llamó, con qué argumentos, si salió bien y cuánto
tardó.

Lo que **no** aparece: el contenido de las conversaciones. Esto audita
acciones, no lecturas. Si quieres ver lo que hablan tus usuarios, que sea una
decisión consciente y no algo que ya estaba ahí.

---

## Límite por usuario

Además del límite por app, hay uno **por usuario** (`rateLimitPerUserMin`,
10/min por defecto). Un solo usuario en bucle ya no puede gastarse el cupo de
todos los demás.

---

## Visitantes y clientes

No todo el que habla es administrador:

- **Cliente con cuenta** → tiene `x-user-key` (su historial es suyo) pero sin
  scopes: el agente le ayuda como cliente, no como operador.
- **Visitante sin cuenta** → usa un identificador estable de tu app (una
  cookie propia, por ejemplo). Mismo trato.

Las herramientas administrativas piden `user-…` explícitamente y rechazan a
quien no lo sea.

---

## Al desplegar

- [ ] Las dos bases (gateway y tu app) aplican el esquema solas al arrancar
      (`prisma db push` en el arranque del contenedor) — no hay paso manual
- [ ] Las herramientas se registran **en el panel del gateway desplegado**: su
      base de datos es otra, lo que registraste en local no viaja
- [ ] Los `endpoint` de las herramientas apuntan a la **URL pública** de tu app,
      no a `localhost`
- [ ] Secreto de herramientas **nuevo** para producción (no reutilices el de
      desarrollo), pegado en los dos lados
- [ ] Comprueba con un usuario de rol limitado que efectivamente no ve lo que
      no debe

---

[← Volver al índice](README.md)
