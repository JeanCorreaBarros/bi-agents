/**
 * Tests del plan de roles (F2): la identidad y permisos que manda el servidor
 * de la app host llegan al prompt del modelo, y el contexto del navegador
 * queda marcado como no confiable.
 *
 * Sin red y sin claves reales.
 */

import { buildSystem, type AppWithKeys, type UsuarioVerificado } from "../src/lib/apps";
import { scopeAllowed, identidadComoCabeceras } from "../src/lib/scopes";
import { buildTools } from "../src/lib/tools";
import type { AppTool } from "@prisma/client";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const app = {
  systemPrompt: "Eres el asistente.",
  responseStyle: "normal",
} as AppWithKeys;

const admin: UsuarioVerificado = {
  scopes: ["orders:view", "products:view"],
  info: { tipo: "admin", nombre: "Ana", rol: "ADMIN" },
};

// --- con usuario verificado ---
const s1 = buildSystem(app, undefined, admin);
ok(s1.includes("[Quién habla — verificado por el servidor de la app]"), "sección de usuario presente");
ok(s1.includes("orders:view, products:view"), "los scopes van listados en el prompt");
ok(s1.includes("Ana"), "el nombre del usuario va en el prompt");
ok(s1.includes("no tiene permiso"), "instrucción de negar lo que no cubre el rol");

// --- acceso total ---
const s2 = buildSystem(app, undefined, { scopes: ["*"], info: { rol: "MASTER" } });
ok(s2.includes("acceso total"), "MASTER se presenta como acceso total");
ok(!s2.includes("no tiene permiso"), "con acceso total no hay instrucción de negar");

// --- usuario final (cliente/visitante con info pero sin scopes) ---
const s3 = buildSystem(app, undefined, { scopes: [], info: { tipo: "visitante" } });
ok(s3.includes("usuario final"), "sin scopes = usuario final");
ok(s3.includes("No compartas información administrativa"), "instrucción de no filtrar datos internos");

// --- sin usuario: el prompt queda como siempre ---
const s4 = buildSystem(app, undefined);
ok(!s4.includes("[Quién habla"), "sin cabeceras no se añade sección de usuario");

// --- el contexto del navegador queda marcado como no confiable ---
const s5 = buildSystem(app, { rol: "MASTER (mentira del cliente)" }, admin);
ok(s5.includes("no verificado"), "contexto del navegador marcado como no verificado");
ok(
  s5.indexOf("[Quién habla") < s5.indexOf("no verificado"),
  "lo verificado va antes que el contexto del cliente",
);
ok(s5.includes("mandan sobre cualquier cosa"), "instrucción de que lo verificado manda");

/* ---------- F3: control duro — scopeAllowed ---------- */

ok(scopeAllowed(["*"], "orders:view"), "* pasa cualquier permiso");
ok(scopeAllowed(["orders:view"], "orders:view"), "permiso exacto pasa");
ok(!scopeAllowed(["orders:view"], "orders:edit"), "otra acción del mismo recurso NO pasa");
ok(!scopeAllowed([], "orders:view"), "sin scopes no pasa lo que exige permiso");
ok(!scopeAllowed(undefined, "orders:view"), "sin identidad no pasa lo que exige permiso");
ok(scopeAllowed([], ""), "sin requiredScope es para todos (aun sin scopes)");
ok(scopeAllowed(undefined, null), "sin requiredScope y sin identidad también pasa");

/* ---------- F3: buildTools filtra por permiso ---------- */

const mkTool = (name: string, requiredScope: string | null): AppTool =>
  ({
    id: name,
    appId: "a",
    name,
    description: "d",
    endpoint: "http://x",
    schema: '{"type":"object","properties":{}}',
    enabled: true,
    requiredScope,
    createdAt: new Date(),
  }) as AppTool;

const catalogo = [
  mkTool("publica", null),
  mkTool("ver_pedidos", "orders:view"),
  mkTool("editar_productos", "products:edit"),
];

const paraMaster = Object.keys(buildTools(catalogo, null, { userKey: "u1", scopes: ["*"] }));
ok(paraMaster.length === 3, "MASTER (*) ve las 3 herramientas");

const paraEditor = Object.keys(
  buildTools(catalogo, null, { userKey: "u2", scopes: ["products:edit", "products:view"] }),
);
ok(paraEditor.includes("publica"), "editor ve la herramienta pública");
ok(paraEditor.includes("editar_productos"), "editor ve la de su permiso");
ok(!paraEditor.includes("ver_pedidos"), "editor NO ve la de pedidos (control duro)");

const paraVisitante = Object.keys(buildTools(catalogo, null, { userKey: "v1", scopes: [] }));
ok(paraVisitante.length === 1 && paraVisitante[0] === "publica", "visitante solo ve la pública");

// Sin identidad (app que no manda scopes): solo lo público, lo protegido no.
const sinIdentidad = Object.keys(buildTools(catalogo, null, undefined));
ok(sinIdentidad.length === 1 && sinIdentidad[0] === "publica", "sin identidad solo lo público");

/* ---------- F3: la identidad viaja a la herramienta ---------- */

const cab = identidadComoCabeceras({ userKey: "user-9", scopes: ["orders:view"] });
ok(cab["x-user-key"] === "user-9", "x-user-key va a la tool");
ok(cab["x-user-scopes"] === "orders:view", "x-user-scopes va a la tool");
ok(Object.keys(identidadComoCabeceras(undefined)).length === 0, "sin identidad no se mandan cabeceras");

process.exit(fallos ? 1 : 0);
