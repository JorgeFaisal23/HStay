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
