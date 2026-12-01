import { describe, expect, it } from "vitest";
import {
  BACKGROUND_DEFAULT,
  backgroundLabel,
  isBackground,
  resolveStoredBackground,
} from "./background";

describe("fondo elegido por el usuario", () => {
  it("acepta solo los fondos conocidos", () => {
    expect(isBackground("white")).toBe(true);
    expect(isBackground("off")).toBe(false);
    expect(isBackground(null)).toBe(false);
  });

  it("respeta lo guardado con la clave nueva", () => {
    expect(resolveStoredBackground("sand", "vivid")).toBe("sand");
  });

  it("migra la intensidad de aurora de la versión anterior", () => {
    expect(resolveStoredBackground(null, "off")).toBe("white");
    expect(resolveStoredBackground(null, "vivid")).toBe("vivid");
  });

  it("cae al predeterminado con valores desconocidos", () => {
    expect(resolveStoredBackground("rosa", "x")).toBe(BACKGROUND_DEFAULT);
    expect(resolveStoredBackground(null, null)).toBe(BACKGROUND_DEFAULT);
  });

  it("nombra el liso según el tema para no llamar blanco a un fondo oscuro", () => {
    expect(backgroundLabel("white", false)).toBe("Blanco");
    expect(backgroundLabel("white", true)).toBe("Carbón");
  });
});
