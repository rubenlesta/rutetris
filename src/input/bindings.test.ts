import { describe, expect, it } from "vitest";
import {
  DEFAULT_KEY_BINDINGS,
  findBindingConflicts,
  isReservedKeyCode,
  swapKeyBinding,
  tryBindKey,
} from "./bindings";

describe("key binding helpers", () => {
  it("detects conflicts and can exchange bindings", () => {
    expect(
      findBindingConflicts(DEFAULT_KEY_BINDINGS, "ArrowRight", "left"),
    ).toEqual(["right"]);

    const result = tryBindKey(DEFAULT_KEY_BINDINGS, "left", "ArrowRight");
    expect(result).toMatchObject({
      ok: false,
      reason: "conflict",
      conflicts: ["right"],
    });

    const swapped = swapKeyBinding(DEFAULT_KEY_BINDINGS, "left", "ArrowRight");
    expect(swapped.left).toEqual(["ArrowRight"]);
    expect(swapped.right).toEqual(["ArrowLeft"]);
    expect(swapped.rotateClockwise).toEqual(["KeyX", "ArrowUp"]);
  });

  it("rejects browser-reserved keys", () => {
    expect(isReservedKeyCode("F5")).toBe(true);
    expect(tryBindKey(DEFAULT_KEY_BINDINGS, "left", "F5")).toMatchObject({
      ok: false,
      reason: "reserved",
    });
  });
});
