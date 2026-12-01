/**
 * Candado del seed (prisma/seed.ts). El seed borra TODAS las tablas antes de
 * cargar la demo; apuntado por error a producción, la vaciaría. Por eso:
 *
 * - Una base vacía (sin arrendadoras ni usuarios) se siembra sin más.
 * - Una base con datos solo se borra si SEED_ALLOW_WIPE trae exactamente el
 *   nombre de esa base. Hay que escribirlo a propósito: no hay valor que
 *   sirva para cualquier base.
 *
 * Módulo puro para poder probarlo sin base de datos.
 */

/** Nombre de la base de una URL de PostgreSQL, o null si no se puede leer. */
export function databaseNameFrom(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
    return name || null;
  } catch {
    return null;
  }
}

/** Por qué el seed no debe borrar esta base, o null si puede. */
export function seedWipeError(input: {
  databaseName: string | null;
  hasData: boolean;
  confirm: string | undefined;
}): string | null {
  if (!input.hasData) return null;
  if (!input.databaseName) {
    return "No se pudo leer el nombre de la base en DIRECT_URL / DATABASE_URL; el seed no borra una base que no puede identificar.";
  }
  if (input.confirm?.trim() === input.databaseName) return null;
  return [
    `La base "${input.databaseName}" ya tiene datos y el seed la borraría completa.`,
    "Si de verdad es una base de desarrollo o de la demo, vuelve a correrlo con",
    `SEED_ALLOW_WIPE=${input.databaseName}`,
    "Nunca contra producción.",
  ].join("\n");
}
