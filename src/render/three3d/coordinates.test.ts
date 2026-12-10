import { describe, expect, it } from "vitest";
import { effectToWorld, cellToWorld } from "./coordinates";

describe("3D board coordinates", () => {
  it("maps visible cells with the vertical axis inverted", () => {
    expect(cellToWorld(0, 2)).toEqual({ x: -4.5, y: 9.5, z: 0 });
    expect(cellToWorld(9, 21)).toEqual({ x: 4.5, y: -9.5, z: 0 });
  });

  it("omits the two hidden rows and out-of-board columns", () => {
    expect(cellToWorld(0, 0)).toBeNull();
    expect(cellToWorld(0, 1)).toBeNull();
    expect(cellToWorld(10, 2)).toBeNull();
  });

  it("maps effect coordinates from the top-left board origin", () => {
    expect(effectToWorld(5, 10, 0.4)).toEqual({ x: 0, y: 0, z: 0.4 });
    expect(effectToWorld(0, 0)).toEqual({ x: -5, y: 10, z: 0 });
  });
});
