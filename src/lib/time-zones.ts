import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/clock";

/**
 * Zonas que se ofrecen al elegir la zona de una arrendadora o propiedad.
 * Lista corta y con nombres de lugar: nadie busca "America/Bahia_Banderas"
 * entre cuatrocientas. Si una propiedad ya tiene otra zona válida, el selector
 * la agrega (ver `timeZoneOptions`).
 */
export const TIME_ZONE_GROUPS: { label: string; zones: { id: string; label: string }[] }[] = [
  {
    label: "México",
    zones: [
      { id: "America/Mexico_City", label: "Centro (CDMX, Guadalajara, Monterrey)" },
      { id: "America/Cancun", label: "Quintana Roo (Cancún, Tulum)" },
      { id: "America/Chihuahua", label: "Chihuahua" },
      { id: "America/Mazatlan", label: "Pacífico (Mazatlán, La Paz)" },
      { id: "America/Hermosillo", label: "Sonora" },
      { id: "America/Tijuana", label: "Baja California (Tijuana)" },
      { id: "America/Ciudad_Juarez", label: "Ciudad Juárez" },
      { id: "America/Matamoros", label: "Noreste (Matamoros, Reynosa)" },
    ],
  },
  {
    label: "Estados Unidos",
    zones: [
      { id: "America/New_York", label: "Este (Nueva York, Miami)" },
      { id: "America/Chicago", label: "Centro (Chicago, Houston)" },
      { id: "America/Denver", label: "Montaña (Denver)" },
      { id: "America/Phoenix", label: "Arizona" },
      { id: "America/Los_Angeles", label: "Pacífico (Los Ángeles, San Diego)" },
    ],
  },
  {
    label: "Otros",
    zones: [
      { id: "America/Bogota", label: "Colombia" },
      { id: "America/Lima", label: "Perú" },
      { id: "America/Guatemala", label: "Centroamérica" },
      { id: "America/Santiago", label: "Chile" },
      { id: "America/Argentina/Buenos_Aires", label: "Argentina" },
      { id: "Europe/Madrid", label: "España" },
    ],
  },
];

const LABELS = new Map(
  TIME_ZONE_GROUPS.flatMap((g) => g.zones.map((z) => [z.id, g.label === "Otros" ? z.label : `${g.label}: ${z.label}`] as const)),
);

/** Nombre para mostrar, con el país ("México: Centro (…)"); fuera de la lista, el identificador. */
export function timeZoneLabel(id: string) {
  return LABELS.get(id) ?? id.replaceAll("_", " ");
}

/** Versión corta, sin las ciudades de ejemplo: "México: Centro". */
export function timeZoneShortLabel(id: string) {
  return timeZoneLabel(id).replace(/\s*\(.*\)$/, "");
}

/** Grupos para el selector; agrega `current` si es válida y no está en la lista. */
export function timeZoneOptions(current?: string | null) {
  if (!current || LABELS.has(current) || !isValidTimeZone(current)) return TIME_ZONE_GROUPS;
  return [...TIME_ZONE_GROUPS, { label: "Actual", zones: [{ id: current, label: current.replaceAll("_", " ") }] }];
}

/**
 * Valida la zona que llega de un formulario. Vacía = sin zona propia (`null`).
 * Devuelve `undefined` si no es una zona IANA válida.
 */
export function parseTimeZone(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === "") return null;
  return isValidTimeZone(text) ? text : undefined;
}

export { DEFAULT_TIME_ZONE };
