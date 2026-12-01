import "server-only";
import { cache } from "react";
import { makeOrgClock, type OrgClock } from "@/lib/clock";
import type { OrgDb } from "./scoped";

/**
 * Reloj de la arrendadora para esta petición (ver `OrgClock` en
 * src/lib/clock.ts): su zona y las de las propiedades que tienen una propia.
 */
export const orgClock = cache(async (db: OrgDb): Promise<OrgClock> => {
  const [org, overrides] = await Promise.all([
    db.organization.findFirst({ select: { timeZone: true } }),
    db.building.findMany({ where: { timeZone: { not: null } }, select: { id: true, timeZone: true } }),
  ]);
  return makeOrgClock(org?.timeZone, overrides);
});

/** Zona horaria de la arrendadora. */
export async function orgTimeZone(db: OrgDb): Promise<string> {
  return (await orgClock(db)).timeZone;
}

/**
 * "Ahora" en la zona de la arrendadora. Para lo que es de toda la arrendadora
 * (el mes que se muestra por omisión); lo que pasa en una propiedad usa
 * `buildingNow`. Nunca se guarda como marca de tiempo.
 */
export async function orgNow(db: OrgDb): Promise<Date> {
  return (await orgClock(db)).now;
}

/** "Ahora" en la zona de una propiedad (o la de la arrendadora si no tiene). */
export async function buildingNow(db: OrgDb, buildingId: string | null | undefined): Promise<Date> {
  return (await orgClock(db)).nowFor(buildingId);
}
