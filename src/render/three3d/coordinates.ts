import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  HIDDEN_ROWS,
  VISIBLE_ROWS,
} from "../../core/board";

export interface WorldPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function cellToWorld(
  column: number,
  row: number,
  z = 0,
): WorldPosition | null {
  if (
    !Number.isInteger(column) ||
    column < 0 ||
    column >= BOARD_WIDTH ||
    !Number.isInteger(row) ||
    row < HIDDEN_ROWS ||
    row >= BOARD_HEIGHT
  ) {
    return null;
  }

  return {
    x: column - BOARD_WIDTH / 2 + 0.5,
    y: VISIBLE_ROWS / 2 - (row - HIDDEN_ROWS) - 0.5,
    z,
  };
}

export function effectToWorld(x: number, y: number, z = 0): WorldPosition {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    throw new RangeError("effect coordinates must be finite");
  }

  return {
    x: x - BOARD_WIDTH / 2,
    y: VISIBLE_ROWS / 2 - y,
    z,
  };
}
