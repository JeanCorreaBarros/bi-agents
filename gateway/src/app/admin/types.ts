export type Provider = "openai" | "anthropic";

export type MetodoHttp = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ToolRow = {
  name: string;
  description: string;
  endpoint: string;
  schema: string;
  /** Se puede desconectar desde el lienzo sin borrarla. */
  enabled: boolean;
  /** Permiso que exige ("orders:view"…). null = disponible para todos. */
  requiredScope: string | null;
  /** GET | POST | PUT | PATCH | DELETE. Las creadas a mano son POST. */
  method: MetodoHttp;
  /** Si viene de un Swagger importado, de cuál grupo. null = creada a mano. */
  apiImportadaId: string | null;
};

/** Un Swagger importado: agrupa las herramientas que salieron de ahí. */
export type ApiImportadaRow = {
  id: string;
  name: string;
  baseUrl: string;
  specUrl: string;
  soloLectura: boolean;
  hasAuth: boolean;
  updatedAt: string;
  tools: { name: string; method: MetodoHttp; endpoint: string; enabled: boolean }[];
};

/** Servidor MCP: no se declaran herramientas, se descubren solas. */
export type McpRow = {
  name: string;
  url: string;
  transport: string;
  enabled: boolean;
  /** Si tiene cabecera de autenticación guardada (el valor nunca se envía). */
  hasAuth: boolean;
  /** Permiso que exige todo el servidor. null = disponible para todos. */
  requiredScope: string | null;
};

export type RuleRow = {
  eventType: string;
  instruction: string;
  enabled: boolean;
};

export type AppRow = {
  id: string;
  slug: string;
  name: string;
  provider: Provider;
  model: string;
  temperature: number;
  systemPrompt: string;
  active: boolean;
  showUsage: boolean;
  usageTotal: number;
  avatarEmoji: string;
  accentColor: string;
  /** Rostro del elenco ("" = orbe). */
  persona: string;
  /** Cargo bajo el nombre ("" = ninguno). */
  rol: string;
  allowImages: boolean;
  allowVoice: boolean;
  idleAnimations: string;
  proactive: boolean;
  proactiveCooldownSec: number;
  rules: RuleRow[];
  allowedOrigins: string;
  rateLimitPerMin: number;
  /** Límite por usuario y minuto. 0 = sin límite individual. */
  rateLimitPerUserMin: number;
  /** Carpeta de archivos de este agente. Vacío = la suya, por slug. */
  filesDir: string;
  /** Longitud de las respuestas (F9). */
  responseStyle: string;
  maxOutputTokens: number;
  /** Historial (F8). 0 = no se guarda. */
  historyDays: number;
  /** Moderación (F6) */
  moderation: boolean;
  moderationMaxChars: number;
  moderationBlocklist: string;
  /** Proveedor de respaldo (F6). Vacío = sin respaldo. */
  fallbackProvider: string;
  fallbackModel: string;
  flowLayout: string;
  hasToolSecret: boolean;
  /** Quién creó el agente. null = sin dueño (solo lo ve el propietario). */
  ownerId: string | null;
  ownerName: string | null;
  ownerUsername: string | null;
  appToken: string;
  keys: Provider[];
  tools: ToolRow[];
  mcpServers: McpRow[];
};

export const MODEL_HINTS: Record<Provider, string> = {
  anthropic: "claude-sonnet-5",
  openai: "gpt-4o",
};

export const EMOJI_PRESETS = [
  "💬", "🤖", "✨", "🧭", "📐", "🛒", "🎧", "💡", "📊", "🧩",
];

/** Colores listos para el orbe, pensados para verse bien sobre blanco. */
export const COLOR_PRESETS: { hex: string; name: string }[] = [
  { hex: "#6d5efc", name: "Violeta" },
  { hex: "#3b82f6", name: "Azul" },
  { hex: "#06b6d4", name: "Turquesa" },
  { hex: "#10b981", name: "Esmeralda" },
  { hex: "#f59e0b", name: "Ámbar" },
  { hex: "#f97316", name: "Naranja" },
  { hex: "#ef4444", name: "Rojo" },
  { hex: "#ec4899", name: "Rosa" },
  { hex: "#8b5cf6", name: "Púrpura" },
  { hex: "#363a52", name: "Grafito" },
];

/** Animaciones de "vida" del orbe que se pueden activar. */
export const IDLE_ANIMATIONS: { id: string; label: string; hint: string }[] = [
  { id: "sleeping", label: "Dormir", hint: "Cierra los ojos y le salen zZz" },
  { id: "eating", label: "Comer", hint: "Mastica con ojitos contentos" },
  { id: "chatting", label: "Hablar solo", hint: "Mueve la boca como si charlara" },
  { id: "studying", label: "Estudiar", hint: "Mira hacia abajo y se concentra" },
];
