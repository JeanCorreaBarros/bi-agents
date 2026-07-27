import { tiempoRelativo, agruparPorFecha } from "../widget/AgentChat";

let fallos = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "OK   " : "FALLA"} ${m}`); if (!c) fallos++; };

const hace = (ms: number) => new Date(Date.now() - ms).toISOString();
const MIN = 60_000, H = 3_600_000, D = 86_400_000;

console.log("--- tiempo relativo ---");
ok(tiempoRelativo(hace(10_000)) === "ahora mismo", "10 s → ahora mismo");
ok(tiempoRelativo(hace(5 * MIN)) === "hace 5 min", "5 min");
ok(tiempoRelativo(hace(3 * H)) === "hace 3 horas", "3 horas (plural)");
ok(tiempoRelativo(hace(61 * MIN)) === "hace 1 hora", "1 hora (singular)");

// Cuidado: "ayer" es día de calendario, no 24 h exactas
const anoche = new Date(); anoche.setDate(anoche.getDate() - 1); anoche.setHours(23, 0, 0, 0);
ok(tiempoRelativo(anoche.toISOString()) === "ayer", "anoche a las 23:00 → ayer");
ok(tiempoRelativo(hace(3 * D)) === "hace 3 días", "3 días");
ok(/\d/.test(tiempoRelativo(hace(40 * D))), "más de una semana → fecha");

console.log("\n--- agrupación ---");
const c = (id: string, iso: string) => ({ id, title: id, updatedAt: iso, mensajes: 1 });
const g = agruparPorFecha([
  c("hoy", hace(2 * H)),
  c("ayer", anoche.toISOString()),
  c("semana", hace(4 * D)),
  c("vieja", hace(60 * D)),
]);
ok(g.map((x) => x.etiqueta).join("|") === "Hoy|Ayer|Esta semana|Más antiguas", "grupos en orden");
ok(g[0].items[0].id === "hoy", "cada uno en su grupo");
ok(agruparPorFecha([]).length === 0, "lista vacía → sin grupos");
ok(agruparPorFecha([c("a", hace(H)), c("b", hace(2 * H))])[0].items.length === 2, "agrupa varias del mismo día");

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
