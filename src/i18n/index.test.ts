import { describe, expect, it } from "vitest";
import { en } from "./en";
import { es } from "./es";
import { t } from "./index";

describe("translations", () => {
  it("keeps Spanish and English catalogs in parity", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it("formats effect text in Spanish and English", () => {
    expect(t("es", "effects.points", { points: 300 })).toBe("+300 puntos");
    expect(t("en", "effects.points", { points: 300 })).toBe("+300 points");
    expect(t("es", "effects.tetris")).toBe("TETRIS!");
  });
});
