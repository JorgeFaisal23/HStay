import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, isValidTimeZone, makeOrgClock, perBuilding, zonedNow } from "./clock";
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

describe("makeOrgClock", () => {
  // 30 nov 23:30 en Ciudad de México = 1 dic 00:30 en Cancún = 1 dic 05:30 UTC.
  const instant = new Date("2026-12-01T05:30:00Z");

  it("sin zonas propias, todas las propiedades usan la de la arrendadora", () => {
    const clock = makeOrgClock("America/Mexico_City", [], instant);
    expect(clock.groups).toHaveLength(1);
    expect(clock.nowFor("cualquiera").getDate()).toBe(30);
    expect(clock.now.getDate()).toBe(30);
  });

  it("una propiedad en otra zona tiene su propio hoy", () => {
    const clock = makeOrgClock("America/Mexico_City", [{ id: "cancun", timeZone: "America/Cancun" }], instant);
    expect(clock.nowFor("cancun").getDate()).toBe(1);
    expect(clock.nowFor("cdmx").getDate()).toBe(30);
    expect(clock.zoneFor("cancun")).toBe("America/Cancun");
    expect(clock.zoneFor(null)).toBe("America/Mexico_City");
    expect(clock.groups.map((g) => g.buildings)).toEqual([{ notIn: ["cancun"] }, { in: ["cancun"] }]);
  });

  it("una zona igual a la de la arrendadora o inválida no crea grupo", () => {
    const clock = makeOrgClock(
      "America/Mexico_City",
      [
        { id: "a", timeZone: "America/Mexico_City" },
        { id: "b", timeZone: "Marte/Olimpo" },
      ],
      instant,
    );
    expect(clock.groups).toEqual([expect.objectContaining({ buildings: { notIn: [] } })]);
  });
});

describe("perBuilding", () => {
  const instant = new Date("2026-12-01T05:30:00Z");
  type W = { unit?: { buildingId: object }; day?: number };
  const scope = (buildingId: object): W => ({ unit: { buildingId } });
  const build = (now: Date): W => ({ day: now.getDate() });

  it("con una sola zona devuelve la condición sin filtro de propiedad", () => {
    expect(perBuilding(makeOrgClock(null, [], instant), scope, build)).toEqual({ day: 30 });
  });

  it("con varias zonas arma un OR por zona", () => {
    const clock = makeOrgClock("America/Mexico_City", [{ id: "cancun", timeZone: "America/Cancun" }], instant);
    expect(perBuilding(clock, scope, build)).toEqual({
      OR: [
        { AND: [{ unit: { buildingId: { notIn: ["cancun"] } } }, { day: 30 }] },
        { AND: [{ unit: { buildingId: { in: ["cancun"] } } }, { day: 1 }] },
      ],
    });
  });
});
