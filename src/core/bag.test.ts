import { describe, expect, it } from "vitest";
import { SevenBag } from "./bag";

describe("SevenBag", () => {
  it("returns each piece exactly once per seven draws", () => {
    const bag = new SevenBag(() => 0.42);

    for (let batch = 0; batch < 4; batch += 1) {
      expect(new Set(Array.from({ length: 7 }, () => bag.next())).size).toBe(7);
    }
  });

  it("rejects values outside the RNG contract", () => {
    const bag = new SevenBag(() => 1);
    expect(() => bag.next()).toThrow(RangeError);
  });
});
