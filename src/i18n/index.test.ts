import { describe, expect, it } from "vitest";
import { t } from "./index";

describe("effect translations", () => {
  it("formats effect text in Spanish and English", () => {
    expect(t("es", "effects.points", { points: 300 })).toBe("+300 puntos");
    expect(t("en", "effects.points", { points: 300 })).toBe("+300 points");
    expect(t("es", "effects.tetris")).toBe("TETRIS!");
  });
});
