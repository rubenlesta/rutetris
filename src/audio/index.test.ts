import { describe, expect, it } from "vitest";
import { AudioManager } from "./index";

describe("AudioManager", () => {
  it("does not throw when Web Audio is unavailable", () => {
    const audio = new AudioManager(() => {
      throw new Error("AudioContext unavailable");
    });

    expect(() => {
      audio.resumeFromGesture();
      audio.configure({ muted: false, volume: 1, style: "neon" });
      audio.playMove();
      audio.playLines(4);
      audio.playGameOver();
    }).not.toThrow();
  });

  it("does not create a context when muted", () => {
    let created = false;
    const audio = new AudioManager(() => {
      created = true;
      throw new Error("unexpected context creation");
    });
    audio.configure({ muted: true, volume: 1, style: "retro" });
    audio.playMove();
    expect(created).toBe(false);
  });
});
