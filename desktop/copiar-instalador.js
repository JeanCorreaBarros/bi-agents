/**
 * Deja el instalador recién compilado donde el panel lo busca.
 *
 * Sin esto habría que acordarse de copiarlo a mano después de cada
 * compilación, y el panel seguiría ofreciendo el anterior sin avisar.
 */
const fs = require("fs");
const path = require("path");

const DESTINO = path.join(__dirname, "..", "gateway", "public", "descargas");
const NOMBRES = { win: "AgenteOrbe-Setup-win.exe", mac: "AgenteOrbe-Setup-mac.dmg" };

const so = process.argv[2];
if (!NOMBRES[so]) {
  console.error("Uso: node copiar-instalador.js win|mac");
  process.exit(1);
}

const ext = so === "win" ? ".exe" : ".dmg";
const dist = path.join(__dirname, "dist");

const archivo = fs
  .readdirSync(dist)
  .filter((f) => f.endsWith(ext) && f.toLowerCase().includes("setup") === (so === "win"))
  .map((f) => ({ f, t: fs.statSync(path.join(dist, f)).mtimeMs }))
  .sort((a, b) => b.t - a.t)[0]; // el más reciente

if (!archivo) {
  console.error(`No se encontró ningún ${ext} en dist/`);
  process.exit(1);
}

fs.mkdirSync(DESTINO, { recursive: true });
fs.copyFileSync(path.join(dist, archivo.f), path.join(DESTINO, NOMBRES[so]));

const mb = (fs.statSync(path.join(DESTINO, NOMBRES[so])).size / 1048576).toFixed(0);
console.log(`✓ ${archivo.f} → gateway/public/descargas/${NOMBRES[so]} (${mb} MB)`);
