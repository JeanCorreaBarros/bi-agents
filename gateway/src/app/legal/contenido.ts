/**
 * Textos legales de la web pública (/legal/…).
 *
 * IMPORTANTE: son una base de partida, no asesoría legal. Completa los datos
 * de EMPRESA (los que van entre corchetes) y haz que un abogado los revise
 * según el país donde operes antes de publicar en producción.
 */

export const EMPRESA = {
  marca: "Bi-Agents",
  razonSocial: "Bi-voo Technologies",
  /** NIT. Vacío mientras no lo haya: los textos lo omiten. */
  identificacion: "",
  domicilio: "Barranquilla, Colombia",
  correo: "legal@bi-voo.com",
  correoPrivacidad: "privacidad@bi-voo.com",
  actualizado: "3 de diciembre de 2026",
};

export type Bloque = { h: string; p?: string[]; lista?: string[]; /** Texto tras la lista. */ nota?: string };

export type DocLegal = {
  slug: string;
  titulo: string;
  corto: string;
  resumen: string;
  bloques: Bloque[];
};

const E = EMPRESA;
/** " (NIT …)" solo si hay identificación fiscal. */
const conId = E.identificacion ? ` (${E.identificacion})` : "";

export const DOCS_LEGALES: DocLegal[] = [
  {
    slug: "privacidad",
    titulo: "Política de privacidad",
    corto: "Privacidad",
    resumen: "Qué datos tratamos, para qué, cuánto tiempo los guardamos y cómo ejercer tus derechos.",
    bloques: [
      {
        h: "Responsable del tratamiento",
        p: [
          `${E.razonSocial}${conId}, con domicilio en ${E.domicilio}, es responsable de los datos personales que se tratan a través de ${E.marca}. Puedes escribirnos a ${E.correoPrivacidad}.`,
        ],
      },
      {
        h: "Qué datos tratamos",
        lista: [
          "Datos de cuenta: nombre, usuario, correo (opcional) y contraseña, que guardamos cifrada con un hash; nunca en texto plano.",
          "Datos de uso del panel: inicios de sesión, cambios de configuración y acciones de los agentes, para el registro de auditoría.",
          "Conversaciones con los agentes: los mensajes que tus usuarios envían al widget y las respuestas generadas.",
          "Claves de proveedores de IA que configures: se guardan cifradas y solo se usan para llamar a ese proveedor.",
          "Datos técnicos mínimos: dirección IP y navegador, para seguridad y para limitar intentos abusivos.",
        ],
      },
      {
        h: "Para qué los usamos",
        lista: [
          "Darte acceso al panel y mantener tu sesión iniciada.",
          "Hacer funcionar los agentes y el widget que instalas en tu web.",
          "Proteger la plataforma: detectar accesos indebidos y abusos.",
          "Cumplir obligaciones legales y atender tus solicitudes.",
        ],
        nota: "No vendemos tus datos ni los usamos para publicidad.",
      },
      {
        h: "Base legal",
        p: [
          "Tratamos los datos para ejecutar el servicio que contratas, por nuestro interés legítimo en mantenerlo seguro, para cumplir la ley y, cuando haga falta (por ejemplo, cookies no esenciales), con tu consentimiento, que puedes retirar cuando quieras.",
        ],
      },
      {
        h: "Con quién los compartimos",
        p: [
          "Los mensajes que procesan los agentes se envían al proveedor de IA que tú elijas en la configuración (por ejemplo, Anthropic u OpenAI), bajo sus propias condiciones. Aparte de eso, solo compartimos datos con proveedores de infraestructura que nos prestan servicio y con autoridades cuando la ley lo exija.",
        ],
      },
      {
        h: "Cuánto tiempo los guardamos",
        p: [
          "Mientras tu cuenta esté activa. Si la eliminas, borramos o anonimizamos los datos en un plazo razonable, salvo lo que debamos conservar por obligación legal.",
        ],
      },
      {
        h: "Tus derechos",
        p: [
          `Puedes pedir acceso, corrección, eliminación, oposición, limitación o portabilidad de tus datos escribiendo a ${E.correoPrivacidad}. También puedes reclamar ante la autoridad de protección de datos de tu país.`,
        ],
      },
      {
        h: "Seguridad",
        p: [
          "Usamos contraseñas con hash, claves cifradas, sesiones firmadas, permisos por rol y registro de auditoría. Ningún sistema es infalible: si detectamos un incidente que te afecte, te avisaremos.",
        ],
      },
    ],
  },
  {
    slug: "terminos",
    titulo: "Términos y condiciones",
    corto: "Términos",
    resumen: "Las reglas para usar Bi-Agents: tu cuenta, el uso aceptable, los agentes y nuestras responsabilidades.",
    bloques: [
      {
        h: "Aceptación",
        p: [
          `Al crear una cuenta o usar ${E.marca} aceptas estos términos. Si los usas en nombre de una empresa, declaras que puedes obligarla.`,
        ],
      },
      {
        h: "Tu cuenta",
        lista: [
          "Eres responsable de lo que se haga con tu usuario y de mantener tu contraseña en secreto.",
          "Las cuentas nuevas quedan pendientes hasta que un administrador las activa.",
          "Avísanos de inmediato si sospechas un acceso no autorizado.",
        ],
      },
      {
        h: "Uso aceptable",
        p: ["No puedes usar la plataforma para:"],
        lista: [
          "Actividades ilegales, fraude, suplantación o envío de spam.",
          "Atacar, sobrecargar o intentar saltarte la seguridad del servicio.",
          "Tratar datos personales de terceros sin una base legal para hacerlo.",
        ],
      },
      {
        h: "Los agentes y sus acciones",
        p: [
          "Los agentes generan respuestas con modelos de IA y pueden equivocarse. Tú decides qué procesos les enseñas, qué permisos les das y qué acciones requieren tu aprobación. Revisa los resultados importantes antes de darlos por buenos.",
        ],
      },
      {
        h: "Tu contenido",
        p: [
          "Lo que subes, enseñas o generas con tus agentes sigue siendo tuyo. Nos das permiso solo para procesarlo en la medida necesaria para prestarte el servicio.",
        ],
      },
      {
        h: "Planes y pagos",
        p: [
          "Las condiciones de cada plan (precio, límites y renovación) se indican al contratarlo. Puedes cancelar en cualquier momento; la cancelación surte efecto al final del periodo pagado.",
        ],
      },
      {
        h: "Responsabilidad",
        p: [
          "Prestamos el servicio con diligencia, pero no garantizamos que esté libre de errores o interrupciones. En la medida que la ley lo permita, nuestra responsabilidad se limita a lo que pagaste en los últimos doce meses.",
        ],
      },
      {
        h: "Cambios y ley aplicable",
        p: [
          `Podemos actualizar estos términos y te avisaremos de los cambios relevantes. Se rigen por las leyes del país del domicilio de ${E.razonSocial}.`,
        ],
      },
    ],
  },
  {
    slug: "cookies",
    titulo: "Política de cookies",
    corto: "Cookies",
    resumen: "Qué cookies y almacenamiento local usamos, para qué sirven y cómo cambiar tu elección.",
    bloques: [
      {
        h: "Qué son",
        p: [
          "Las cookies y el almacenamiento local son pequeños datos que la web guarda en tu navegador para recordar cosas entre visitas, como que ya iniciaste sesión.",
        ],
      },
      {
        h: "Necesarias (siempre activas)",
        lista: [
          "admin_session: mantiene tu sesión del panel iniciada. Cookie propia, httpOnly; dura lo que configure tu administrador.",
          "bia_cookies: recuerda tu elección sobre cookies. Almacenamiento local; 12 meses.",
        ],
        nota: "Sin ellas no podrías entrar al panel, por eso no requieren consentimiento.",
      },
      {
        h: "Preferencias",
        lista: [
          "avisosOcultos: recuerda qué avisos del panel cerraste. Almacenamiento local; hasta que lo borres.",
        ],
      },
      {
        h: "Analíticas",
        p: [
          "Hoy no usamos cookies analíticas ni de publicidad. Si algún día las añadimos, solo se activarán si das tu permiso en el panel de preferencias.",
        ],
      },
      {
        h: "Cómo cambiar tu elección",
        p: [
          "Puedes abrir las preferencias de cookies cuando quieras desde el enlace del pie de página. También puedes borrar las cookies desde la configuración de tu navegador; si borras las necesarias, tendrás que volver a iniciar sesión.",
        ],
      },
    ],
  },
  {
    slug: "aviso-legal",
    titulo: "Aviso legal",
    corto: "Aviso legal",
    resumen: "Quién está detrás de Bi-Agents y las condiciones de uso de esta web.",
    bloques: [
      {
        h: "Titular",
        lista: [
          `Razón social: ${E.razonSocial}`,
          ...(E.identificacion ? [`Identificación fiscal: ${E.identificacion}`] : []),
          `Domicilio: ${E.domicilio}`,
          `Contacto: ${E.correo}`,
        ],
      },
      {
        h: "Propiedad intelectual",
        p: [
          `La marca ${E.marca}, el diseño de esta web, sus textos, ilustraciones y código pertenecen a ${E.razonSocial} o a sus licenciantes. No puedes copiarlos ni distribuirlos sin permiso.`,
        ],
      },
      {
        h: "Enlaces",
        p: [
          "Si esta web enlaza a sitios de terceros, no respondemos de su contenido ni de sus políticas.",
        ],
      },
    ],
  },
];

export function docLegal(slug: string): DocLegal | undefined {
  return DOCS_LEGALES.find((d) => d.slug === slug);
}
