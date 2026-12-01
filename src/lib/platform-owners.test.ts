import { describe, expect, it } from "vitest";
import { isPlatformOwnerEmail, platformOwnerEmails } from "./platform-owners";

describe("dueños técnicos de la plataforma", () => {
  it("lee la lista separada por comas, sin espacios ni mayúsculas", () => {
    const env = { PLATFORM_OWNER_EMAILS: " Jorge@Ejemplo.com, ,otra@ejemplo.com,no-es-correo " };
    expect([...platformOwnerEmails(env)]).toEqual(["jorge@ejemplo.com", "otra@ejemplo.com"]);
    expect(isPlatformOwnerEmail("JORGE@ejemplo.com ", env)).toBe(true);
    expect(isPlatformOwnerEmail("nadie@ejemplo.com", env)).toBe(false);
  });

  it("sin la variable, nadie es dueño técnico", () => {
    expect(platformOwnerEmails({}).size).toBe(0);
    expect(isPlatformOwnerEmail("jorge@ejemplo.com", {})).toBe(false);
    expect(isPlatformOwnerEmail(null, { PLATFORM_OWNER_EMAILS: "a@b.mx" })).toBe(false);
  });
});
