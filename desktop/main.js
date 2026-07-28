/**
 * Agente Orbe — proceso principal.
 *
 * Monta dos ventanas:
 *
 *   1. EL ORBE  — pequeña, sin marco, transparente y siempre encima. Es lo
 *      que "vive" en el escritorio. Se puede arrastrar a cualquier esquina y
 *      recuerda dónde la dejaste.
 *   2. EL CHAT  — se abre al hacer clic en el orbe, justo al lado.
 *
 * Habla con tu gateway por la API compatible con OpenAI (/v1/chat/completions),
 * así que el escritorio no es un caso especial: usa la misma puerta que
 * cualquier otra app.
 *
 * La clave de API se guarda en el disco del usuario, no en el código. Sin
 * configurar, la app abre la ventana de ajustes en vez de fallar en silencio.
 */

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, shell } = require("electron");
const path = require("path");
const fs = require("fs");

/** Configuración del usuario: URL del gateway y clave. */
const RUTA_CONFIG = () => path.join(app.getPath("userData"), "config.json");

function leerConfig() {
  try {
    return JSON.parse(fs.readFileSync(RUTA_CONFIG(), "utf8"));
  } catch {
    return { url: "", clave: "", x: null, y: null, color: "#6d5efc" };
  }
}

function guardarConfig(parcial) {
  const nuevo = { ...leerConfig(), ...parcial };
  try {
    fs.writeFileSync(RUTA_CONFIG(), JSON.stringify(nuevo, null, 2));
  } catch {
    /* si no se puede escribir, la app sigue: solo no recuerda */
  }
  return nuevo;
}

let ventanaOrbe = null;
let ventanaChat = null;
let bandeja = null;

const ORBE = { ancho: 130, alto: 130 };
const CHAT = { ancho: 380, alto: 560 };

/* ==========================================================================
   El orbe
   ========================================================================== */

/**
 * ¿Esa posición cae dentro de alguna pantalla conectada?
 *
 * Se exige que quepa un trozo razonable del orbe, no solo un píxel: una
 * ventana asomando 3 px por el borde es, en la práctica, invisible.
 */
function posicionVisible(x, y) {
  if (typeof x !== "number" || typeof y !== "number") return false;
  const MARGEN_MINIMO = 40;
  return screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return (
      x + MARGEN_MINIMO > a.x &&
      y + MARGEN_MINIMO > a.y &&
      x < a.x + a.width - MARGEN_MINIMO &&
      y < a.y + a.height - MARGEN_MINIMO
    );
  });
}

/** Devuelve el orbe a su esquina, visible. */
function recolocarOrbe() {
  if (!ventanaOrbe) return crearOrbe();
  const a = screen.getPrimaryDisplay().workArea;
  const b = ventanaOrbe.getBounds();
  const x = a.x + a.width - b.width - 30;
  const y = a.y + a.height - b.height - 30;
  ventanaOrbe.setPosition(x, y);
  ventanaOrbe.show();
  guardarConfig({ x, y });
  if (ventanaChat?.isVisible()) colocarChat();
}

function crearOrbe() {
  const cfg = leerConfig();
  const pantalla = screen.getPrimaryDisplay().workAreaSize;

  // El lado depende del tamaño elegido para el orbe.
  const lado = (cfg.tamano ?? 84) + 46;
  ORBE.ancho = lado;
  ORBE.alto = lado;

  // Por defecto, abajo a la derecha: donde la gente espera un asistente.
  const porDefecto = {
    x: pantalla.width - ORBE.ancho - 30,
    y: pantalla.height - ORBE.alto - 30,
  };

  // Si la posición guardada ya no cae en ninguna pantalla, se vuelve a la de
  // por defecto. Pasa al desconectar un monitor, al cambiar la resolución, o
  // si un arrastre la mandó fuera: sin esto la app arranca "bien" pero el
  // orbe queda invisible y parece que no funciona.
  const pos = posicionVisible(cfg.x, cfg.y) ? { x: cfg.x, y: cfg.y } : porDefecto;
  const { x, y } = pos;

  ventanaOrbe = new BrowserWindow({
    width: ORBE.ancho,
    height: ORBE.alto,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    // No sale en la barra de tareas ni en Alt+Tab: es un adorno vivo del
    // escritorio, no una ventana con la que uno "cambia de tarea".
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Por encima incluso de las ventanas a pantalla completa.
  ventanaOrbe.setAlwaysOnTop(true, "screen-saver");
  ventanaOrbe.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  ventanaOrbe.loadFile(path.join(__dirname, "renderer", "orbe.html"));

  // Al soltarlo en otro sitio, se recuerda para el próximo arranque.
  ventanaOrbe.on("moved", () => {
    const [nx, ny] = ventanaOrbe.getPosition();
    guardarConfig({ x: nx, y: ny });
    if (ventanaChat?.isVisible()) colocarChat();
  });

  ventanaOrbe.on("closed", () => {
    ventanaOrbe = null;
  });
}

/* ==========================================================================
   El chat
   ========================================================================== */

/**
 * Pega el chat al orbe, y lo voltea si no cabe por ese lado.
 *
 * Se miden los tamaños REALES de las ventanas en vez de usar las constantes:
 * con la pantalla escalada (125 %, 150 %…) Windows redondea a píxeles físicos
 * y una ventana pedida de 130 acaba midiendo 132. Usando los números de
 * diseño, el chat aparecía desplazado del orbe justo en esa diferencia.
 */
function colocarChat() {
  if (!ventanaChat || !ventanaOrbe) return;

  const orbe = ventanaOrbe.getBounds();
  const chat = ventanaChat.getBounds();
  // La pantalla donde está el orbe, no siempre la principal: con dos
  // monitores, el chat se abría en el otro.
  const pantalla = screen.getDisplayMatching(orbe).workArea;
  const HUECO = 10;

  // Alineado por el borde derecho del orbe, y encima de él.
  let x = orbe.x + orbe.width - chat.width;
  let y = orbe.y - chat.height - HUECO;

  // Si no cabe arriba, se abre hacia abajo.
  if (y < pantalla.y) y = orbe.y + orbe.height + HUECO;
  // Y si tampoco cabe abajo, se centra verticalmente contra el borde.
  if (y + chat.height > pantalla.y + pantalla.height) {
    y = pantalla.y + pantalla.height - chat.height - HUECO;
  }
  // Lo mismo en horizontal.
  x = Math.max(
    pantalla.x + HUECO,
    Math.min(x, pantalla.x + pantalla.width - chat.width - HUECO),
  );

  ventanaChat.setPosition(Math.round(x), Math.round(y));
}

function crearChat() {
  ventanaChat = new BrowserWindow({
    width: CHAT.ancho,
    height: CHAT.alto,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  ventanaChat.setAlwaysOnTop(true, "screen-saver");
  ventanaChat.loadFile(path.join(__dirname, "renderer", "chat.html"));

  // Al perder el foco se esconde: un panel flotante que se queda abierto
  // estorbando es justo lo que no queremos en un escritorio.
  //
  // El margen de gracia NO es un parche cosmético: al hacer clic en el orbe,
  // el foco pasa a SU ventana, así que el chat nacía y se cerraba en el mismo
  // gesto. Desde la bandeja funcionaba, y desde el orbe parecía que el clic
  // no hacía nada.
  ventanaChat.on("blur", () => {
    if (Date.now() < ignorarBlurHasta) return;
    if (!ventanaChat.webContents.isDevToolsFocused()) ventanaChat.hide();
  });

  ventanaChat.on("closed", () => {
    ventanaChat = null;
  });
}

/** Hasta cuándo se ignora el `blur` del chat (ver el comentario de arriba). */
let ignorarBlurHasta = 0;

function alternarChat() {
  if (!ventanaChat) crearChat();
  if (ventanaChat.isVisible()) {
    ventanaChat.hide();
    return;
  }
  ignorarBlurHasta = Date.now() + 500;
  colocarChat();
  ventanaChat.show();
  ventanaChat.focus();
  // Al abrirlo, el cursor ya está en el campo de escribir.
  ventanaChat.webContents.send("enfocar-entrada");
}

/* ==========================================================================
   Bandeja del sistema
   ========================================================================== */

function crearBandeja() {
  const icono = path.join(__dirname, "assets", "icon.png");
  if (!fs.existsSync(icono)) return; // sin icono, se salta la bandeja

  bandeja = new Tray(icono);
  bandeja.setToolTip("Agente Orbe");
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Abrir chat", click: alternarChat },
      { label: "Traer el orbe a la vista", click: recolocarOrbe },
      {
        label: "Mostrar / ocultar orbe",
        click: () => {
          if (!ventanaOrbe) return crearOrbe();
          ventanaOrbe.isVisible() ? ventanaOrbe.hide() : ventanaOrbe.show();
        },
      },
      { type: "separator" },
      {
        label: "Configuración",
        click: () => {
          alternarChat();
          ventanaChat?.webContents.send("abrir-ajustes");
        },
      },
      { type: "separator" },
      { label: "Salir", click: () => app.quit() },
    ]),
  );
  bandeja.on("click", alternarChat);
}

/* ==========================================================================
   Puente con las ventanas
   ========================================================================== */

/** Límites del tamaño del orbe, en píxeles. */
const TAM = { min: 48, max: 140, def: 84 };
const entre = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * La ventana se ajusta al orbe con un margen fijo alrededor.
 *
 * Ese margen no es decorativo: ahí caben las manos, la nubecita de pensar y
 * el crecimiento al pasar el ratón. Sin él, Electron los recortaría contra el
 * borde de la ventana.
 */
const MARGEN = 46;

ipcMain.handle("config:leer", () => {
  const c = leerConfig();
  return {
    url: c.url,
    clave: c.clave,
    color: c.color,
    tamano: c.tamano ?? TAM.def,
    opacidad: c.opacidad ?? 1,
    configurado: Boolean(c.url && c.clave),
  };
});

ipcMain.handle("config:guardar", (_e, datos) => {
  const tamano = entre(Math.round(Number(datos.tamano) || TAM.def), TAM.min, TAM.max);
  const opacidad = entre(Number(datos.opacidad ?? 1), 0.25, 1);

  const c = guardarConfig({
    url: String(datos.url ?? "").trim().replace(/\/+$/, ""),
    clave: String(datos.clave ?? "").trim(),
    color: String(datos.color ?? "#6d5efc"),
    tamano,
    opacidad,
  });

  // La ventana crece o encoge con el orbe, manteniendo su esquina superior
  // izquierda: si se redimensionara desde el centro, el orbe "saltaría".
  if (ventanaOrbe) {
    const lado = tamano + MARGEN;
    const b = ventanaOrbe.getBounds();
    ventanaOrbe.setBounds({ x: b.x, y: b.y, width: lado, height: lado });
    ventanaOrbe.webContents.send("config-cambiada", {
      color: c.color,
      tamano,
      opacidad,
    });
  }
  return { ok: true };
});

ipcMain.on("orbe:click", alternarChat);

/**
 * Arrastre del orbe, movido desde su propio JavaScript.
 *
 * Electron tiene `-webkit-app-region: drag`, que mueve la ventana solo con
 * CSS, pero esa zona se traga los eventos del ratón: o arrastras, o detectas
 * el clic, no las dos. Como el orbe necesita ambas cosas, se mueve a mano.
 */
ipcMain.on("orbe:mover", (_e, d) => {
  if (!ventanaOrbe) return;
  const [x, y] = ventanaOrbe.getPosition();
  ventanaOrbe.setPosition(Math.round(x + (d?.dx ?? 0)), Math.round(y + (d?.dy ?? 0)));
});

ipcMain.on("orbe:soltado", () => {
  if (!ventanaOrbe) return;
  const [x, y] = ventanaOrbe.getPosition();
  // Si el arrastre lo dejó fuera de toda pantalla, vuelve a su esquina en
  // vez de guardarse en un sitio del que no se puede recuperar.
  if (!posicionVisible(x, y)) return recolocarOrbe();
  guardarConfig({ x, y });
  if (ventanaChat?.isVisible()) colocarChat();
});
ipcMain.on("chat:cerrar", () => ventanaChat?.hide());
ipcMain.on("app:salir", () => app.quit());
ipcMain.on("abrir-externo", (_e, url) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
});

/** El orbe avisa de su estado para que el chat y el orbe vayan a la vez. */
ipcMain.on("estado", (_e, estado) => {
  ventanaOrbe?.webContents.send("estado", estado);
});

/* ==========================================================================
   Arranque
   ========================================================================== */

// Una sola instancia: dos orbes en el escritorio no tienen sentido.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    ventanaOrbe?.show();
    alternarChat();
  });

  app.whenReady().then(() => {
    crearOrbe();
    crearChat();
    crearBandeja();

    // Sin configurar, se abre directamente en los ajustes.
    const c = leerConfig();
    if (!c.url || !c.clave) {
      setTimeout(() => {
        alternarChat();
        ventanaChat?.webContents.send("abrir-ajustes");
      }, 800);
    }
  });

  // En macOS la app sigue viva aunque se cierren las ventanas: es lo normal
  // para algo que vive en la barra de menús.
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (!ventanaOrbe) crearOrbe();
  });
}
