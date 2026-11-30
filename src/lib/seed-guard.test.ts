import { describe, expect, it } from "vitest";
import { databaseNameFrom, seedWipeError } from "./seed-guard";

describe("databaseNameFrom", () => {
  it("lee el nombre de la base de la URL", () => {
    expect(databaseNameFrom("postgresql://u:p@localhost:5433/apprentas_dev")).toBe("apprentas_dev");
    expect(databaseNameFrom("postgresql://u:p@host.render.com/apprentas?sslmode=require")).toBe("apprentas");
  });

  it("devuelve null sin URL, sin base o con una URL inválida", () => {
    expect(databaseNameFrom(undefined)).toBeNull();
    expect(databaseNameFrom("postgresql://u:p@localhost:5433")).toBeNull();
    expect(databaseNameFrom("no es una url")).toBeNull();
  });
});

describe("seedWipeError", () => {
  it("una base vacía se siembra sin confirmación", () => {
    expect(seedWipeError({ databaseName: "apprentas", hasData: false, confirm: undefined })).toBeNull();
  });

  it("una base con datos exige SEED_ALLOW_WIPE con su nombre exacto", () => {
    const base = { databaseName: "apprentas", hasData: true };
    expect(seedWipeError({ ...base, confirm: undefined })).toMatch(/SEED_ALLOW_WIPE=apprentas/);
    expect(seedWipeError({ ...base, confirm: "true" })).not.toBeNull();
    expect(seedWipeError({ ...base, confirm: "apprentas_dev" })).not.toBeNull();
    expect(seedWipeError({ ...base, confirm: "apprentas" })).toBeNull();
  });

  it("no borra una base con datos que no puede identificar", () => {
    expect(seedWipeError({ databaseName: null, hasData: true, confirm: "apprentas" })).not.toBeNull();
  });
});
