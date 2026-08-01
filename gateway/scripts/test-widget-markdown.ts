/**
 * Prueba del formato ligero del widget (widget/AgentChat.tsx): negrita,
 * cursiva, código, enlaces, imágenes, listas y las sugerencias rápidas
 * (`%% opción | opción`).
 *
 *   npm run test:widget-markdown
 *
 * Todo se arma como elementos de React, nunca con HTML crudo — así que la
 * mitad de esta prueba es justamente confirmar que un enlace con esquema
 * peligroso (`javascript:...`) nunca llega a convertirse en un `<a>`, sino
 * que se queda como texto inerte.
 *
 * Sin red, sin base de datos: renderiza a HTML estático con
 * `react-dom/server` y compara el resultado, sin necesidad de navegador.
 */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { conFormato, bloques, separarSugerencias, urlSegura } from "../widget/AgentChat";

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
  if (!c) fallos++;
};

const html = (nodos: React.ReactNode[]) =>
  renderToStaticMarkup(React.createElement(React.Fragment, null, ...nodos));

/* ============ formato en línea ============ */
console.log("\n--- formato en línea ---");

ok(html(conFormato("hola", "k")) === "hola", "texto sin marcas queda igual que antes");
ok(html(conFormato("**fuerte**", "k")) === "<strong>fuerte</strong>", "negrita");
ok(html(conFormato("*cursiva*", "k")) === "<em>cursiva</em>", "cursiva con asterisco");
ok(html(conFormato("_cursiva_", "k")) === "<em>cursiva</em>", "cursiva con guión bajo");
ok(html(conFormato("`code`", "k")).includes("<code"), "código entre comillas invertidas");
ok(
  html(conFormato("**a** y *b*", "k")) === "<strong>a</strong> y <em>b</em>",
  "negrita no se confunde con cursiva cuando van juntas",
);

const linkHtml = html(conFormato("[ver más](https://x.com/a)", "k"));
ok(linkHtml.includes('href="https://x.com/a"'), "enlace con href correcto");
ok(
  linkHtml.includes('target="_blank"') && linkHtml.includes("noopener"),
  "el enlace se abre aparte y sin filtrar el referrer",
);

const imgHtml = html(conFormato("![foto](https://x.com/f.jpg)", "k"));
ok(
  imgHtml.includes('src="https://x.com/f.jpg"') && imgHtml.includes('alt="foto"'),
  "imagen con src y alt — así es como llega la foto de un producto",
);

/* ============ urlSegura: lo que nunca debe colarse ============ */
console.log("\n--- urlSegura ---");

ok(urlSegura("javascript:alert(1)") === null, "rechaza javascript:");
ok(urlSegura("data:text/html,<script>1</script>") === null, "rechaza data: fuera de imágenes");
ok(
  urlSegura("data:image/png;base64,abc", true) === "data:image/png;base64,abc",
  "acepta data:image SOLO si se permite explícitamente",
);
ok(urlSegura("http://x.com") === "http://x.com", "acepta http");
ok(urlSegura("https://x.com") === "https://x.com", "acepta https");

const linkPeligroso = html(conFormato("[click](javascript:alert(1))", "k"));
ok(!linkPeligroso.includes("<a"), "un enlace con esquema peligroso NO se convierte en <a>");
ok(linkPeligroso.includes("javascript:alert"), "el texto original se conserva tal cual, sin perderlo");

/* ============ bloques: listas y saltos de línea ============ */
console.log("\n--- bloques ---");

const sinListas = html(bloques("línea uno\nlínea dos", "b"));
ok(
  sinListas === "<span>línea uno\nlínea dos</span>",
  `sin listas, conserva el salto de línea REAL — el white-space:pre-wrap ya lo mostraba así (${JSON.stringify(sinListas)})`,
);

const conLista = html(bloques("Elige:\n- uno\n- dos", "b"));
ok(
  conLista.includes("<ul") && conLista.includes("<li>uno</li>") && conLista.includes("<li>dos</li>"),
  `agrupa líneas '- ' consecutivas en una lista de verdad (${conLista})`,
);
ok(conLista.startsWith("<span>Elige:</span>"), "el texto antes de la lista se conserva aparte");

const numerada = html(bloques("1. primero\n2. segundo", "b"));
ok(numerada.includes("<ol") && numerada.includes("<li>primero</li>"), "también agrupa listas numeradas");

/* ============ sugerencias rápidas ============ */
console.log("\n--- sugerencias rápidas (%% opción | opción) ---");

const s1 = separarSugerencias("Aquí tienes el producto.\n%% Sí | No | ¿Puedo ver precios?");
ok(s1.texto === "Aquí tienes el producto.", `separa el texto de las opciones (${JSON.stringify(s1.texto)})`);
ok(
  JSON.stringify(s1.opciones) === JSON.stringify(["Sí", "No", "¿Puedo ver precios?"]),
  `las tres opciones, en orden (${JSON.stringify(s1.opciones)})`,
);

const s2 = separarSugerencias("Este producto cuesta el 20% menos que el anterior.");
ok(
  s2.opciones.length === 0 && s2.texto === s2.texto,
  "un '%' normal en medio de una frase no dispara nada (no empieza la línea con '%%')",
);

const s3 = separarSugerencias("Sin sugerencias aquí.");
ok(s3.opciones.length === 0 && s3.texto === "Sin sugerencias aquí.", "texto normal, sin cambios");

const s4 = separarSugerencias("%% Uno | | Dos |   ");
ok(
  JSON.stringify(s4.opciones) === JSON.stringify(["Uno", "Dos"]),
  `descarta opciones vacías entre '|' repetidos (${JSON.stringify(s4.opciones)})`,
);

console.log(fallos === 0 ? "\nTodo en orden." : `\n${fallos} prueba(s) FALLARON.`);
process.exitCode = fallos === 0 ? 0 : 1;
