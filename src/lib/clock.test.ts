import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, isValidTimeZone, zonedNow } from "./clock";
import { periodKey } from "./format";
import { startOfToday } from "./payments";

describe("zonedNow", () => {
  it("a las 21:30 en Ciudad de México sigue siendo el mismo día, aunque en UTC ya sea mañana", () => {
    const now = zonedNow("America/Mexico_City", new Date("2026-11-30T03:30:00Z"));
    expect([now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()]).toEqual([
      2026, 11, 29, 21, 30,
    ]);
  });

  it("el periodo cambia con el mes de la arrendadora, no con el del servidor", () => {
    const instant = new Date("2026-12-01T04:00:00Z"); // 30 nov, 22:00 en CDMX
    expect(periodKey(zonedNow("America/Mexico_City", instant))).toBe("2026-11");
    expect(periodKey(zonedNow("UTC", instant))).toBe("2026-12");
  });

  it("Cancún va una hora adelante de Ciudad de México", () => {
    const instant = new Date("2026-06-15T12:00:00Z");
    expect(zonedNow("America/Cancun", instant).getHours()).toBe(7);
    expect(zonedNow("America/Mexico_City", instant).getHours()).toBe(6);
  });

  it("startOfToday sobre la hora de la arrendadora da su medianoche", () => {
    const today = startOfToday(zonedNow("America/Mexico_City", new Date("2026-11-30T03:30:00Z")));
    expect([today.getDate(), today.getHours()]).toEqual([29, 0]);
  });

  it("una zona inválida o vacía usa la predeterminada", () => {
    const instant = new Date("2026-11-30T03:30:00Z");
    const expected = zonedNow(DEFAULT_TIME_ZONE, instant).getTime();
    expect(zonedNow("Marte/Olimpo", instant).getTime()).toBe(expected);
    expect(zonedNow(null, instant).getTime()).toBe(expected);
  });
});

describe("isValidTimeZone", () => {
  it("acepta identificadores IANA y rechaza lo demás", () => {
    expect(isValidTimeZone("America/Cancun")).toBe(true);
    expect(isValidTimeZone("no-es-zona")).toBe(false);
  });
});
