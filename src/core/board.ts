import { getPieceCells, type Piece, type PieceId } from "./pieces";

export const BOARD_WIDTH = 10;
export const VISIBLE_ROWS = 20;
export const HIDDEN_ROWS = 2;
export const BOARD_HEIGHT = VISIBLE_ROWS + HIDDEN_ROWS;

export type Board = readonly (readonly (PieceId | null)[])[];

export interface ClearedBoard {
  readonly board: Board;
  readonly linesCleared: number;
}

export function createBoard(): Board {
  return Array.from({ length: BOARD_HEIGHT }, () =>
    Array<PieceId | null>(BOARD_WIDTH).fill(null),
  );
}

export function canPlace(board: Board, piece: Piece): boolean {
  return getPieceCells(piece).every(({ x, y }) => {
    if (x < 0 || x >= BOARD_WIDTH || y < 0 || y >= BOARD_HEIGHT) return false;
    return board[y]?.[x] === null;
  });
}

export function placePiece(board: Board, piece: Piece): Board {
  if (!canPlace(board, piece)) {
    throw new RangeError("Cannot place a colliding piece");
  }

  const next = board.map((row) => [...row]);
  for (const { x, y } of getPieceCells(piece)) {
    next[y]![x] = piece.id;
  }
  return next;
}

export function clearLines(board: Board): ClearedBoard {
  const remaining = board.filter((row) => row.some((cell) => cell === null));
  const linesCleared = BOARD_HEIGHT - remaining.length;
  const emptyRows = Array.from({ length: linesCleared }, () =>
    Array<PieceId | null>(BOARD_WIDTH).fill(null),
  );

  return { board: [...emptyRows, ...remaining], linesCleared };
}

export function isLockOut(piece: Piece): boolean {
  return getPieceCells(piece).every(({ y }) => y < HIDDEN_ROWS);
}

export function getGhostPiece(board: Board, piece: Piece): Piece {
  let ghost = piece;
  while (canPlace(board, { ...ghost, y: ghost.y + 1 })) {
    ghost = { ...ghost, y: ghost.y + 1 };
  }
  return ghost;
}
