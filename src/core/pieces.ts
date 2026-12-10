export const PIECE_IDS = ["I", "O", "T", "S", "Z", "J", "L"] as const;

export type PieceId = (typeof PIECE_IDS)[number];
export type Rotation = 0 | 1 | 2 | 3;

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export interface Piece {
  readonly id: PieceId;
  readonly rotation: Rotation;
  readonly x: number;
  readonly y: number;
}

type LocalCell = readonly [x: number, y: number];

const SHAPES: Readonly<Record<PieceId, readonly LocalCell[]>> = {
  I: [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ],
  O: [
    [1, 0],
    [2, 0],
    [1, 1],
    [2, 1],
  ],
  T: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  J: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  L: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
};

export function createPiece(id: PieceId): Piece {
  return { id, rotation: 0, x: 3, y: 0 };
}

export function rotatePiece(piece: Piece, direction: -1 | 1): Piece {
  if (piece.id === "O") return piece;

  return {
    ...piece,
    rotation: ((piece.rotation + direction + 4) % 4) as Rotation,
  };
}

export function getPieceCells(piece: Piece): Cell[] {
  return SHAPES[piece.id].map(([initialX, initialY]) => {
    let x = initialX;
    let y = initialY;

    for (let turn = 0; turn < piece.rotation; turn += 1) {
      [x, y] = [3 - y, x];
    }

    return { x: piece.x + x, y: piece.y + y };
  });
}
