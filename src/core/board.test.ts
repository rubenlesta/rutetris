import { describe, expect, it } from "vitest";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  canPlace,
  clearLines,
  createBoard,
  getGhostPiece,
  isLockOut,
  placePiece,
} from "./board";
import { createPiece } from "./pieces";

describe("board", () => {
  it("creates a 10 by 22 board and detects walls and occupied cells", () => {
    const board = createBoard();
    expect(board).toHaveLength(BOARD_HEIGHT);
    expect(board[0]).toHaveLength(BOARD_WIDTH);
    expect(canPlace(board, { ...createPiece("T"), x: -1 })).toBe(false);

    const occupied = placePiece(board, { ...createPiece("O"), x: 3, y: 5 });
    expect(canPlace(occupied, { ...createPiece("O"), x: 3, y: 5 })).toBe(false);
    expect(canPlace(board, { ...createPiece("O"), y: -1 })).toBe(false);
  });

  it("clears complete rows and shifts remaining rows down", () => {
    const board = createBoard().map((row) => [...row]);
    board[20] = Array(BOARD_WIDTH).fill("I");
    board[21] = Array(BOARD_WIDTH).fill("T");
    board[19]![0] = "L";

    const cleared = clearLines(board);
    expect(cleared.linesCleared).toBe(2);
    expect(cleared.rows).toEqual([20, 21]);
    expect(cleared.visualRows[0]?.cells).toEqual(Array(BOARD_WIDTH).fill("I"));
    expect(cleared.board[21]?.[0]).toBe("L");
    expect(cleared.board[0]?.every((cell) => cell === null)).toBe(true);
  });

  it("marks lock out only when every block is above visible rows", () => {
    expect(isLockOut({ ...createPiece("O"), y: 0 })).toBe(true);
    expect(isLockOut({ ...createPiece("T"), y: 1 })).toBe(false);
  });

  it("finds the ghost landing position without mutating the active piece or board", () => {
    const board = createBoard();
    const active = createPiece("T");
    const before = board.map((row) => [...row]);

    expect(getGhostPiece(board, active).y).toBe(20);
    expect(active.y).toBe(0);
    expect(board).toEqual(before);
  });
});
