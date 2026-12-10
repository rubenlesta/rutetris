import { describe, expect, it } from "vitest";
import { Game } from "../core/game";
import { KeyboardInput } from "./keyboard";

describe("KeyboardInput", () => {
  it("uses its own DAS/ARR repeat timing and stops on key release", () => {
    const game = new Game(() => 0.5);
    game.start();
    const input = new KeyboardInput(game, {}, null);

    input.keyDown("ArrowRight");
    expect(game.state.active?.x).toBe(4);
    input.update(149);
    expect(game.state.active?.x).toBe(4);
    input.update(1);
    expect(game.state.active?.x).toBe(5);
    input.update(80);
    expect(game.state.active?.x).toBe(7);

    input.keyUp("ArrowRight");
    input.update(500);
    expect(game.state.active?.x).toBe(7);
    input.dispose();
  });

  it("toggles pause without relying on browser key-repeat", () => {
    const game = new Game(() => 0.5);
    game.start();
    const input = new KeyboardInput(game, {}, null);

    input.keyDown("KeyP");
    input.keyDown("KeyP");
    expect(game.state.phase).toBe("paused");
    input.keyUp("KeyP");
    input.keyDown("KeyP");
    expect(game.state.phase).toBe("playing");
    input.dispose();
  });

  it("applies changed key bindings immediately and disables input while modal UI is open", () => {
    const game = new Game(() => 0.5);
    game.start();
    const input = new KeyboardInput(game, {}, null);
    const initialX = game.state.active?.x;

    input.updateSettings({
      dasMs: 200,
      arrMs: 35,
      bindings: {
        left: ["KeyA"],
        right: ["KeyD"],
        softDrop: ["KeyS"],
        hardDrop: ["Space"],
        rotateCounterclockwise: ["KeyZ"],
        rotateClockwise: ["KeyX"],
        hold: ["KeyC"],
        pause: ["Escape"],
      },
    });
    expect(input.keyDown("ArrowLeft")).toBe(false);
    expect(input.keyDown("KeyA")).toBe(true);
    expect(game.state.active?.x).toBe((initialX ?? 0) - 1);

    input.setEnabled(false);
    expect(input.keyDown("KeyD")).toBe(false);
    input.setEnabled(true);
    expect(input.keyDown("KeyD")).toBe(true);
    input.dispose();
  });
});
