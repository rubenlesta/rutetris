import { describe, expect, it } from "vitest";
import {
  Game,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  gravityIntervalMs,
  levelForLines,
  scoreClear,
} from "./game";
import { createBoard } from "./board";
import { createPiece } from "./pieces";

describe("Game", () => {
  it("keeps a five-piece queue and supports one hold per lock", () => {
    const game = new Game(() => 0.3);
    game.start();
    const start = game.state;
    expect(start.next).toHaveLength(5);
    expect(game.hold()).toBe(true);
    const held = game.state.held;
    expect(held).toBe(start.active?.id);
    expect(game.state.active?.id).toBe(start.next[0]);
    expect(game.hold()).toBe(false);

    game.hardDrop();
    expect(game.state.holdUsed).toBe(false);
    const nextActive = game.state.active?.id;
    expect(game.hold()).toBe(true);
    expect(game.state.active?.id).toBe(held);
    expect(game.state.held).toBe(nextActive);
  });

  it("applies gravity and derives level from every ten cleared lines", () => {
    const game = new Game(() => 0.5);
    game.start();
    const before = game.state.active?.y;
    game.tick(999);
    expect(game.state.active?.y).toBe(before);
    game.tick(1);
    expect(game.state.active?.y).toBe((before ?? 0) + 1);
    expect(gravityIntervalMs(1)).toBe(1000);
    expect(gravityIntervalMs(2)).toBeCloseTo(793);
    expect([0, 9, 10, 19, 20].map(levelForLines)).toEqual([1, 1, 2, 2, 3]);
    expect(scoreClear(1, 1, -1, false).combo).toBe(0);
  });

  it("honors the grounded lock delay and limits movement resets", () => {
    const game = new Game(() => 0.25);
    game.start();
    let drops = 0;
    while (game.softDrop()) {
      drops += 1;
    }
    expect(drops).toBeGreaterThan(0);
    const groundedPiece = game.state.active;
    game.tick(LOCK_DELAY_MS - 1);
    expect(game.state.active).toEqual(groundedPiece);
    expect(game.state.lockElapsedMs).toBe(LOCK_DELAY_MS - 1);
    game.tick(1);
    expect(game.state.active).not.toEqual(groundedPiece);
    expect(game.state.lockResets).toBe(0);

    while (game.softDrop()) {
      drops += 1;
    }
    game.tick(400);
    const firstResetMove = game.move(-1) || game.move(1);
    expect(firstResetMove).toBe(true);
    expect(game.state.lockElapsedMs).toBe(0);
    let direction: -1 | 1 = -1;
    while (game.state.lockResets < MAX_LOCK_RESETS) {
      if (game.move(direction)) {
        continue;
      }
      direction = direction === -1 ? 1 : -1;
    }
    expect(game.state.lockResets).toBe(MAX_LOCK_RESETS);
    game.tick(400);
    const movedAtResetLimit =
      game.move(direction) || game.move(direction === -1 ? 1 : -1);
    expect(movedAtResetLimit).toBe(true);
    expect(game.state.lockElapsedMs).toBe(400);
    game.tick(LOCK_DELAY_MS - 401);
    expect(game.state.active).not.toBeNull();
    game.tick(1);
    expect(game.state.lockResets).toBe(0);
  });

  it("scores combos and back-to-back tetrises", () => {
    expect(scoreClear(1, 2, -1, false).points).toBe(200);
    expect(scoreClear(2, 1, 0, false).points).toBe(350);
    expect(scoreClear(1, 2, 0, false).points).toBe(300);
    expect(scoreClear(4, 1, -1, false)).toEqual({
      points: 800,
      combo: 0,
      backToBack: true,
    });
    expect(scoreClear(4, 1, 0, true).points).toBe(1250);
    expect(scoreClear(1, 1, 0, true).backToBack).toBe(false);
    expect(scoreClear(0, 1, 2, true)).toEqual({
      points: 0,
      combo: -1,
      backToBack: true,
    });
  });

  it("ends the game when the next piece cannot spawn", () => {
    const game = new Game(() => 0.42);
    game.start();
    for (
      let count = 0;
      count < 200 && game.state.phase === "playing";
      count += 1
    ) {
      game.hardDrop();
    }
    expect(game.state.phase).toBe("gameOver");
    expect(game.state.gameOverReason).toBe("blockOut");
  });

  it("reports lock out when a grounded piece is wholly above the visible field", () => {
    const game = new Game(() => 0.42);
    game.start();
    const board = createBoard().map((row) => [...row]);
    board[2]![3] = "I";
    board[2]![4] = "I";
    board[2]![5] = "I";

    // Seed this rare top-out layout directly to keep the test deterministic.
    expect(Reflect.set(game, "board", board)).toBe(true);
    expect(Reflect.set(game, "active", createPiece("T"))).toBe(true);
    expect(game.hardDrop()).toBe(0);
    expect(game.state.phase).toBe("gameOver");
    expect(game.state.gameOverReason).toBe("lockOut");
  });

  it("does not advance while paused and returns an immutable snapshot", () => {
    const game = new Game(() => 0.5);
    game.start();
    const state = game.state;
    game.pause();
    game.tick(5000);
    expect(game.state.active).toEqual(state.active);
    expect(() => (state.board[0] as unknown[]).push("I")).toThrow();
    game.resume();
    expect(game.state.phase).toBe("playing");
  });
});
