import { describe, expect, it } from "vitest";
import { DEFAULT_RENDER_SETTINGS } from "../renderer";
import { hexColorToThree, settingsColorsToThree } from "./colors";

describe("Three.js color conversion", () => {
  it("converts RGB hex colors to Three.js numeric colors", () => {
    expect(hexColorToThree("#0b1118")).toBe(0x0b1118);
    expect(() => hexColorToThree("not-a-color")).toThrow(RangeError);
  });

  it("maps settings background, grid, and all piece colors", () => {
    expect(settingsColorsToThree(DEFAULT_RENDER_SETTINGS)).toEqual({
      background: 0x0b1118,
      grid: 0x1d2a35,
      pieces: {
        I: 0x55d7e8,
        O: 0xf6ca52,
        T: 0xbd8cff,
        S: 0x65d88d,
        Z: 0xff7180,
        J: 0x619bff,
        L: 0xff9d59,
      },
    });
  });
});
