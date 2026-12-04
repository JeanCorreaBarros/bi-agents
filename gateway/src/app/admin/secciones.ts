/**
 * Secciones de la ficha de un agente.
 *
 * Antes las 17 tarjetas se pintaban a la vez en tres columnas arrastrables.
 * Eran demasiadas para leerlas de un vistazo, así que ahora se reparten en
 * bloques y solo se ve el que esté abierto. El menú lateral y el tablero leen
 * esta misma lista, para que no puedan descuadrarse.
 *
 * El orden de `paneles` manda dentro de cada sección; el de `SECCIONES`, en el
 * menú.
 */
export type Seccion = {
  id: string;
  titulo: string;
  /** Qué se ajusta aquí. Sale bajo el título de la sección. */
  descripcion: string;
  /** Ids de las tarjetas de AppDashboard que caen en esta sección. */
  paneles: string[];
};

export const SECCIONES: Seccion[] = [
  {
    id: "general",
    titulo: "General",
    descripcion: "Quién es el agente, cómo se ve y cómo se comporta.",
    paneles: ["identidad", "apariencia", "vida", "longitud"],
  },
  {
    id: "capacidades",
    titulo: "Capacidades",
    descripcion: "Qué sabe hacer y con qué herramientas cuenta.",
    paneles: ["capacidades", "equipo", "herramientas", "api-importada", "mcp", "proactividad"],
  },
  {
    id: "conexiones",
    titulo: "Conexiones",
    descripcion: "Cómo se conecta con el proveedor de IA y con tus apps.",
    paneles: ["clave", "api", "escritorio"],
  },
  {
    id: "datos",
    titulo: "Datos y registros",
    descripcion: "Qué se guarda de las conversaciones y de lo que ejecuta.",
    paneles: ["historial", "auditoria"],
  },
  {
    id: "seguridad",
    titulo: "Seguridad",
    descripcion: "Límites, moderación y operaciones delicadas.",
    paneles: ["proteccion", "seguridad", "dueno", "desarrollo", "peligrosa"],
  },
];

export const SECCION_POR_DEFECTO = SECCIONES[0].id;

/**
 * Si alguien añade una tarjeta y olvida asignarla a una sección, se muestra en
 * General en vez de desaparecer del panel sin dejar rastro.
 */
export function seccionDe(panelId: string): string {
  return (
    SECCIONES.find((s) => s.paneles.includes(panelId))?.id ??
    SECCION_POR_DEFECTO
  );
}
