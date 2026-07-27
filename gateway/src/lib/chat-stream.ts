/**
 * Construye la respuesta en streaming con respaldo de proveedor y moderación
 * de salida (F6).
 *
 * Está separado del route a propósito: aquí no se sabe nada de OpenAI ni de
 * Prisma, solo se reciben "intentos" (cosas que producen texto poco a poco).
 * Así se puede probar entero sin red ni claves.
 *
 * Dos decisiones que conviene entender:
 *
 * 1. EL RESPALDO SOLO ENTRA SI NO SE HA EMITIDO NADA. Si el proveedor falla a
 *    mitad de una frase, cambiar de proveedor produciría una respuesta pegada
 *    a otra, sin sentido. En ese caso se cierra con un aviso.
 *
 * 2. MODERAR LA SALIDA OBLIGA A ACUMULARLA. No se puede filtrar algo que ya
 *    salió por el cable. Por eso, cuando la moderación de salida está activa,
 *    la respuesta se retiene y se envía de golpe: se pierde el efecto de
 *    escritura, pero el filtro sirve de algo. Con la moderación apagada se
 *    transmite normal.
 */

export type Intento = {
  /** Para los logs: "openai/gpt-5-nano". */
  etiqueta: string;
  abrir: () => AsyncIterable<string>;
};

export type OpcionesStream = {
  /** El primero es el principal; los siguientes, respaldos. */
  intentos: Intento[];
  /** Retener la respuesta para poder filtrarla antes de enviarla. */
  bufferizar: boolean;
  /** Revisión de la salida completa. Devuelve el texto que se envía. */
  revisarSalida?: (texto: string) => Promise<{ permitido: boolean; mensaje?: string }>;
  /** Mensaje al usuario cuando ya no quedan intentos. */
  mensajeDeFallo: (e: unknown) => string;
  /** ¿Merece la pena probar el siguiente intento con este error? */
  esReintentable: (e: unknown) => boolean;
  /** Avisos para el log. */
  alFallo?: (etiqueta: string, e: unknown, quedanIntentos: boolean) => void;
  alBloquearSalida?: () => void;
  /**
   * El texto que el usuario acabó viendo. Se llama con la respuesta ya
   * filtrada, no con la que generó el modelo: el historial tiene que
   * coincidir con lo que pasó de verdad en la conversación.
   */
  alTextoFinal?: (texto: string) => Promise<void> | void;
  /** Limpieza garantizada (cerrar sesiones MCP, etc.). */
  alTerminar?: () => Promise<void> | void;
};

export function streamConRespaldo(o: OpcionesStream): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const enviar = (s: string) => controller.enqueue(enc.encode(s));
      let emitido = false; // ¿ya vio algo el usuario?
      let salida = "";
      let fallo: unknown = null;

      try {
        for (let i = 0; i < o.intentos.length; i++) {
          const intento = o.intentos[i];
          try {
            salida = "";
            for await (const parte of intento.abrir()) {
              salida += parte;
              if (!o.bufferizar) {
                enviar(parte);
                emitido = true;
              }
            }
            fallo = null;
            break; // salió bien
          } catch (e) {
            fallo = e;
            // Con texto ya enviado no se puede reempezar sin quedar incoherente.
            const puedeSeguir =
              !emitido && o.esReintentable(e) && i < o.intentos.length - 1;
            o.alFallo?.(intento.etiqueta, e, puedeSeguir);
            if (!puedeSeguir) break;
          }
        }

        if (fallo) {
          // Si ya había texto en pantalla, se añade el aviso en línea aparte.
          const aviso = (emitido ? "\n\n" : "") + o.mensajeDeFallo(fallo);
          enviar(aviso);
          // Se guarda lo que quedó en pantalla, aunque esté a medias: es lo
          // que el usuario va a ver si vuelve mañana.
          await o.alTextoFinal?.(salida + aviso);
          return;
        }

        let final = salida;
        if (o.bufferizar) {
          const v = (await o.revisarSalida?.(salida)) ?? { permitido: true };
          if (!v.permitido) {
            o.alBloquearSalida?.();
            final = v.mensaje ?? "Prefiero no responder a eso.";
          }
          enviar(final);
        }
        await o.alTextoFinal?.(final);
      } finally {
        await o.alTerminar?.();
        controller.close();
      }
    },
  });
}
