/**
 * Reloj de la arrendadora.
 *
 * El servidor corre en UTC y las fechas de calendario se guardan con esa
 * convención (mediodía o medianoche "local" del servidor, ver
 * `parseDateInput`). Lo único que depende del lugar es QUÉ DÍA ES HOY: a las
 * 19:00 en Ciudad de México ya es el día siguiente en UTC.
 *
 * `zonedNow` devuelve un Date cuyos campos locales (año, mes, día, hora…) son
 * la hora de pared en la zona de la arrendadora. Se le pasa a las funciones de
 * calendario que ya reciben `now` (startOfToday, periodKey, buildTodayItems…)
 * y todo lo demás sigue igual.
 *
 * Nunca se guarda como marca de tiempo: no es un instante real. Para
 * `createdAt`, `paidAt`, `reviewedAt`, etc. se sigue usando `new Date()`.
 */

export const DEFAULT_TIME_ZONE = "America/Mexico_City";

/** ¿Es un identificador IANA que entiende este runtime? */
export function isValidTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** La hora de pared en `timeZone`, como campos locales de un Date. */
export function zonedNow(timeZone: string | null | undefined, now = new Date()): Date {
  const zone = timeZone && isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const parts = Object.fromEntries(
    formatterFor(zone)
      .formatToParts(now)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;
  return new Date(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    now.getMilliseconds(),
  );
}

/** Propiedades con zona propia (las demás usan la de la arrendadora). */
export type ZoneOverride = { id: string; timeZone: string | null };

/** Grupo de propiedades que comparten zona y, por lo tanto, "hoy". */
export type ZoneGroup = {
  timeZone: string;
  now: Date;
  /** Filtro por propiedad: las de la lista (`in`) o todas menos esas (`notIn`). */
  buildings: { in: string[] } | { notIn: string[] };
};

/**
 * Reloj de una arrendadora con propiedades en varias zonas.
 *
 * - `now` / `timeZone`: los de la arrendadora; deciden el mes que se muestra
 *   por omisión en pantallas de toda la arrendadora (Cobros, Servicios…).
 * - `nowFor(buildingId)`: la hora de pared de esa propiedad; decide vencimientos,
 *   "hoy" y fechas futuras de lo que pasa ahí.
 * - `groups`: una entrada por zona distinta, para armar filtros en la base
 *   (ver `perBuilding`). Con una sola zona, hay un solo grupo.
 */
export type OrgClock = {
  timeZone: string;
  now: Date;
  zoneFor(buildingId: string | null | undefined): string;
  nowFor(buildingId: string | null | undefined): Date;
  groups: ZoneGroup[];
};

function resolveZone(timeZone: string | null | undefined, fallback: string) {
  return timeZone && isValidTimeZone(timeZone) ? timeZone : fallback;
}

export function makeOrgClock(
  orgTimeZone: string | null | undefined,
  overrides: ZoneOverride[],
  instant = new Date(),
): OrgClock {
  const timeZone = resolveZone(orgTimeZone, DEFAULT_TIME_ZONE);
  const zoneById = new Map<string, string>();
  for (const building of overrides) {
    const zone = resolveZone(building.timeZone, timeZone);
    if (zone !== timeZone) zoneById.set(building.id, zone);
  }

  const nowByZone = new Map<string, Date>();
  const nowIn = (zone: string) => {
    let value = nowByZone.get(zone);
    if (!value) {
      value = zonedNow(zone, instant);
      nowByZone.set(zone, value);
    }
    return value;
  };

  const idsByZone = new Map<string, string[]>();
  for (const [id, zone] of zoneById) idsByZone.set(zone, [...(idsByZone.get(zone) ?? []), id]);

  const groups: ZoneGroup[] = [
    { timeZone, now: nowIn(timeZone), buildings: { notIn: [...zoneById.keys()] } },
    ...[...idsByZone].map(([zone, ids]) => ({ timeZone: zone, now: nowIn(zone), buildings: { in: ids } })),
  ];

  const zoneFor = (buildingId: string | null | undefined) => (buildingId && zoneById.get(buildingId)) || timeZone;
  return {
    timeZone,
    now: nowIn(timeZone),
    zoneFor,
    nowFor: (buildingId) => nowIn(zoneFor(buildingId)),
    groups,
  };
}

/**
 * Condición de Prisma que usa el "hoy" de cada propiedad: `build(now)` para
 * cada zona, limitada a sus propiedades con `scope`. Con una sola zona
 * devuelve `build(now)` tal cual, sin filtro extra.
 *
 *   perBuilding(clock, (b) => ({ lease: { unit: { buildingId: b } } }),
 *               (now) => ({ dueDate: { lt: startOfToday(now) } }))
 */
export function perBuilding<W extends object>(
  clock: Pick<OrgClock, "groups">,
  scope: (buildings: ZoneGroup["buildings"]) => W,
  build: (now: Date) => W,
): W {
  if (clock.groups.length === 1) return build(clock.groups[0].now);
  return { OR: clock.groups.map((group) => ({ AND: [scope(group.buildings), build(group.now)] })) } as unknown as W;
}
