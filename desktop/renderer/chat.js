/**
 * La ventana de chat.
 *
 * Habla con el gateway por /v1/chat/completions, el endpoint compatible con
 * OpenAI. Es decir: el escritorio no es un caso especial, entra por la misma
 * puerta que cualquier otra app que uses. Si mañana el protocolo cambia, se
 * arregla en un sitio.
 *
 * El historial de esta sesión vive en memoria a propósito: el historial de
 * verdad lo guarda el gateway, atado al usuario (campo `user` de la API).
 */

const $ = (id) => document.getElementById(id);

const cajaMensajes = $("mensajes");
const vacio = $("vacio");
const form = $("form");
const entrada = $("entrada");
const btnEnviar = $("enviar");
const estado = $("estado");
const ajustes = $("ajustes");

let config = { url: "", clave: "", color: "#6d5efc" };
let ocupado = false;
/** Historial de la conversación en curso, en formato OpenAI. */
const mensajes = [];

/* ==========================================================================
   Configuración
   ========================================================================== */

async function cargarConfig() {
  config = (await window.puente.leerConfig()) ?? config;
  $("url").value = config.url ?? "";
  $("clave").value = config.clave ?? "";
  $("color").value = config.color ?? "#6d5efc";
  $("tamano").value = config.tamano ?? 84;
  $("opacidad").value = Math.round((config.opacidad ?? 1) * 100);
  refrescarAspecto();
  document.documentElement.style.setProperty("--acento", config.color ?? "#6d5efc");

  if (!config.url || !config.clave) {
    estado.textContent = "Sin configurar";
    abrirAjustes();
  } else {
    estado.textContent = "Listo";
    probarConexion();
  }
}

/**
 * Pregunta a /v1/models para saber si la clave sirve y cómo se llama el
 * agente. Vale la pena: es preferible avisar al arrancar que dejar que el
 * primer mensaje falle sin explicación.
 */
async function probarConexion() {
  try {
    const r = await fetch(`${config.url}/v1/models`, {
      headers: { Authorization: `Bearer ${config.clave}` },
    });
    if (!r.ok) {
      estado.textContent = r.status === 401 ? "Clave rechazada" : `Error ${r.status}`;
      return;
    }
    const d = await r.json();
    const nombre = d?.data?.[0]?.id;
    if (nombre) $("nombre").textContent = nombre;
    estado.textContent = "Listo";
  } catch {
    estado.textContent = "Sin conexión";
  }
}

function abrirAjustes() {
  $("err").textContent = "";
  ajustes.classList.add("visible");
}

/** Los números que acompañan a los deslizadores. */
function refrescarAspecto() {
  $("v-tam").textContent = $("tamano").value;
  $("v-op").textContent = $("opacidad").value;
}

/**
 * Al mover un deslizador, el orbe cambia AL MOMENTO, sin pulsar Guardar: es
 * un ajuste visual, y elegirlo a ciegas para ver el resultado después no
 * tiene sentido.
 */
for (const id of ["tamano", "opacidad", "color"]) {
  $(id).addEventListener("input", () => {
    refrescarAspecto();
    window.puente.guardarConfig({
      url: $("url").value.trim().replace(/\/+$/, ""),
      clave: $("clave").value.trim(),
      color: $("color").value,
      tamano: Number($("tamano").value),
      opacidad: Number($("opacidad").value) / 100,
    });
  });
}

$("btn-ajustes").onclick = abrirAjustes;
$("cancelar").onclick = () => ajustes.classList.remove("visible");
$("btn-cerrar").onclick = () => window.puente.cerrarChat();
window.puente.alAbrirAjustes(abrirAjustes);

/**
 * El código de vinculación trae dentro la dirección, la clave y el color.
 * Al pegarlo se rellenan los campos, que quedan a la vista: así se ve qué se
 * va a guardar en vez de aceptar una cadena a ciegas.
 */
$("codigo").addEventListener("input", (e) => {
  const txt = e.target.value.trim();
  if (!txt) return;
  try {
    const d = JSON.parse(
      decodeURIComponent(escape(atob(txt.replace(/-/g, "+").replace(/_/g, "/")))),
    );
    if (!d.u || !d.k) throw new Error("incompleto");
    $("url").value = d.u;
    $("clave").value = d.k;
    if (d.c) $("color").value = d.c;
    if (d.n) $("nombre").textContent = d.n;
    $("err").textContent = "";
    e.target.value = "";
    e.target.placeholder = "✓ Código aplicado — pulsa Guardar";
  } catch {
    $("err").textContent = "Ese código no es válido. Cópialo entero.";
  }
});

$("guardar").onclick = async () => {
  const url = $("url").value.trim().replace(/\/+$/, "");
  const clave = $("clave").value.trim();

  if (!/^https?:\/\//i.test(url)) {
    $("err").textContent = "La dirección debe empezar por http:// o https://";
    return;
  }
  if (!clave.startsWith("agk_")) {
    $("err").textContent = "La clave debe empezar por agk_";
    return;
  }

  await window.puente.guardarConfig({
    url,
    clave,
    color: $("color").value,
    tamano: Number($("tamano").value),
    opacidad: Number($("opacidad").value) / 100,
  });
  ajustes.classList.remove("visible");
  await cargarConfig();
  entrada.focus();
};

/* ==========================================================================
   Conversación
   ========================================================================== */

function pintar(texto, quien) {
  vacio?.remove();
  const div = document.createElement("div");
  div.className = `msg ${quien}`;
  div.textContent = texto;
  cajaMensajes.appendChild(div);
  cajaMensajes.scrollTop = cajaMensajes.scrollHeight;
  return div;
}

function marcarEstado(modo) {
  window.puente.informarEstado({ modo });
  estado.textContent =
    modo === "pensando" ? "Pensando…" : modo === "hablando" ? "Escribiendo…" : "Listo";
}

form.onsubmit = async (e) => {
  e.preventDefault();
  const texto = entrada.value.trim();
  if (!texto || ocupado) return;

  if (!config.url || !config.clave) {
    abrirAjustes();
    return;
  }

  entrada.value = "";
  pintar(texto, "yo");
  mensajes.push({ role: "user", content: texto });

  ocupado = true;
  btnEnviar.disabled = true;
  marcarEstado("pensando");

  // Burbuja con puntitos hasta que llegue la primera palabra.
  const burbuja = pintar("", "agente");
  burbuja.classList.add("escribiendo");
  burbuja.innerHTML = "<span></span><span></span><span></span>";

  let acumulado = "";

  /** Cambia los puntitos por texto la primera vez que llega algo. */
  const escribir = (texto) => {
    burbuja.classList.remove("escribiendo");
    burbuja.textContent = texto;
  };

  try {
    const r = await fetch(`${config.url}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.clave}`,
      },
      body: JSON.stringify({
        messages: mensajes,
        stream: true,
        // Identifica a este equipo ante el gateway, para que guarde el
        // historial de ESTE usuario y no lo mezcle con el de otros.
        user: "escritorio",
      }),
    });

    if (!r.ok) {
      const d = await r.json().catch(() => null);
      escribir(
        d?.error?.message ??
          (r.status === 401
            ? "La clave no es válida. Revísala en la configuración."
            : `No se pudo conectar (error ${r.status}).`),
      );
      return;
    }

    // Lectura del stream con el formato de eventos de OpenAI.
    const lector = r.body.getReader();
    const dec = new TextDecoder();
    let resto = "";

    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      resto += dec.decode(value, { stream: true });

      // Los eventos van separados por línea en blanco.
      const partes = resto.split("\n\n");
      resto = partes.pop() ?? "";

      for (const parte of partes) {
        const linea = parte.split("\n").find((l) => l.startsWith("data: "));
        if (!linea) continue;
        const datos = linea.slice(6).trim();
        if (datos === "[DONE]") continue;
        try {
          const trozo = JSON.parse(datos);
          const delta = trozo?.choices?.[0]?.delta?.content;
          if (delta) {
            acumulado += delta;
            escribir(acumulado);
            cajaMensajes.scrollTop = cajaMensajes.scrollHeight;
            marcarEstado("hablando");
          }
        } catch {
          /* trozo incompleto: llegará entero en la siguiente vuelta */
        }
      }
    }

    if (acumulado) mensajes.push({ role: "assistant", content: acumulado });
    else escribir("El agente no devolvió nada.");
  } catch (err) {
    escribir(`No se pudo conectar con el gateway. ${String(err.message ?? err)}`);
  } finally {
    ocupado = false;
    btnEnviar.disabled = false;
    marcarEstado("idle");
    entrada.focus();
  }
};

// Al abrirse desde el orbe, el cursor ya está en el campo de escribir.
window.puente.alEnfocarEntrada(() => entrada.focus());

cargarConfig();
