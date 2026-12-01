/**
 * Fondo de la app que elige cada persona (DESIGN.md §16): la aurora en tres
 * intensidades o un color liso. Se guarda en su navegador, como el tema
 * claro/oscuro, no en la cuenta.
 *
 * El valor vive en el atributo `data-bg` de <html>; globals.css lo traduce a
 * tokens (intensidad de la aurora o color liso con superficies sólidas).
 * BACKGROUND_INIT_SCRIPT lo pone antes del primer pintado para que no haya
 * parpadeo al cargar.
 */

export type BackgroundKind = "aurora" | "plain";

export const BACKGROUNDS = [
  { value: "vivid", kind: "aurora", label: { light: "Viva", dark: "Viva" } },
  { value: "normal", kind: "aurora", label: { light: "Normal", dark: "Normal" } },
  { value: "soft", kind: "aurora", label: { light: "Tenue", dark: "Tenue" } },
  // Los lisos tienen par oscuro: el nombre sigue al tema para que "Blanco"
  // nunca describa un fondo oscuro.
  { value: "white", kind: "plain", label: { light: "Blanco", dark: "Carbón" } },
  { value: "pearl", kind: "plain", label: { light: "Perla", dark: "Pizarra" } },
  { value: "sand", kind: "plain", label: { light: "Arena", dark: "Nogal" } },
  { value: "lavender", kind: "plain", label: { light: "Lavanda", dark: "Índigo" } },
] as const satisfies readonly {
  value: string;
  kind: BackgroundKind;
  label: { light: string; dark: string };
}[];

export type Background = (typeof BACKGROUNDS)[number]["value"];

export const BACKGROUND_DEFAULT: Background = "normal";
export const BACKGROUND_STORAGE_KEY = "fondo";

/** Clave y valor de la versión anterior (solo intensidad de aurora). */
const LEGACY_STORAGE_KEY = "aurora";
/** "Apagada" dejaba la página lisa: hoy eso es el fondo blanco. */
const LEGACY_MAP: Record<string, Background> = {
  off: "white",
  soft: "soft",
  normal: "normal",
  vivid: "vivid",
};

const VALUES = BACKGROUNDS.map((b) => b.value) as readonly string[];

export function isBackground(value: unknown): value is Background {
  return typeof value === "string" && VALUES.includes(value);
}

/** Traduce lo guardado (incluida la clave anterior) a un fondo válido. */
export function resolveStoredBackground(
  stored: string | null,
  legacy: string | null,
): Background {
  if (isBackground(stored)) return stored;
  if (legacy !== null && legacy in LEGACY_MAP) return LEGACY_MAP[legacy];
  return BACKGROUND_DEFAULT;
}

export function backgroundLabel(value: Background, dark: boolean): string {
  const option = BACKGROUNDS.find((b) => b.value === value);
  return option ? option.label[dark ? "dark" : "light"] : value;
}

/** Se inyecta tal cual en el layout raíz; no depende de nada más. */
export const BACKGROUND_INIT_SCRIPT = `try{var v=${JSON.stringify(VALUES)},b=localStorage.getItem(${JSON.stringify(
  BACKGROUND_STORAGE_KEY,
)});if(v.indexOf(b)<0){b=(${JSON.stringify(LEGACY_MAP)})[localStorage.getItem(${JSON.stringify(
  LEGACY_STORAGE_KEY,
)})]}if(b)document.documentElement.dataset.bg=b}catch(e){}`;
