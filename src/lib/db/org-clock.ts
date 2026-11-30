import "server-only";
import { cache } from "react";
import { zonedNow } from "@/lib/clock";
import type { OrgDb } from "./scoped";

/** Zona horaria de la arrendadora, una consulta por petición. */
export const orgTimeZone = cache(async (db: OrgDb): Promise<string | null> => {
  const org = await db.organization.findFirst({ select: { timeZone: true } });
  return org?.timeZone ?? null;
});

/**
 * "Ahora" en la zona horaria de la arrendadora (ver src/lib/clock.ts). Solo
 * para decidir qué día es hoy y el periodo actual; nunca se guarda como marca
 * de tiempo.
 */
export async function orgNow(db: OrgDb): Promise<Date> {
  return zonedNow(await orgTimeZone(db));
}
