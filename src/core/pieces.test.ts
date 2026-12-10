import { describe, expect, it } from "vitest";
import {
  createPiece,
  getPieceCells,
  rotatePiece,
  type PieceId,
} from "./pieces";
import { createBoard } from "./board";
import { getWallKickTests, tryRotateWithWallKicks } from "./srs";

describe("pieces", () => {
  it("defines four cells per tetromino and rotates clockwise and back", () => {
    const ids: PieceId[] = ["I", "O", "T", "S", "Z", "J", "L"];
    for (const id of ids) {
      const piece = createPiece(id);
      expect(getPieceCells(piece)).toHaveLength(4);
      const turned = rotatePiece(piece, 1);
      expect(rotatePiece(turned, -1)).toEqual(piece);
    }

    expect(rotatePiece(createPiece("O"), 1).rotation).toBe(0);
    expect(
      getPieceCells(rotatePiece(createPiece("T"), 1)).map(
        ({ x, y }) => `${x},${y}`,
      ),
    ).toEqual(["6,1", "5,0", "5,1", "5,2"]);
  });
});

describe("SRS wall kick tables", () => {
  const cases = [
    {
      from: 0,
      to: 1,
      jlstz: [
        [0, 0],
        [-1, 0],
        [-1, 1],
        [0, -2],
        [-1, -2],
      ],
      i: [
        [0, 0],
        [-2, 0],
        [1, 0],
        [-2, -1],
        [1, 2],
      ],
    },
    {
      from: 1,
      to: 0,
      jlstz: [
        [0, 0],
        [1, 0],
        [1, -1],
        [0, 2],
        [1, 2],
      ],
      i: [
        [0, 0],
        [2, 0],
        [-1, 0],
        [2, 1],
        [-1, -2],
      ],
    },
    {
      from: 1,
      to: 2,
      jlstz: [
        [0, 0],
        [1, 0],
        [1, -1],
        [0, 2],
        [1, 2],
      ],
      i: [
        [0, 0],
        [-1, 0],
        [2, 0],
        [-1, 2],
        [2, -1],
      ],
    },
    {
      from: 2,
      to: 1,
      jlstz: [
        [0, 0],
        [-1, 0],
        [-1, 1],
        [0, -2],
        [-1, -2],
      ],
      i: [
        [0, 0],
        [1, 0],
        [-2, 0],
        [1, -2],
        [-2, 1],
      ],
    },
    {
      from: 2,
      to: 3,
      jlstz: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, -2],
        [1, -2],
      ],
      i: [
        [0, 0],
        [2, 0],
        [-1, 0],
        [2, 1],
        [-1, -2],
      ],
    },
    {
      from: 3,
      to: 2,
      jlstz: [
        [0, 0],
        [-1, 0],
        [-1, -1],
        [0, 2],
        [-1, 2],
      ],
      i: [
        [0, 0],
        [-2, 0],
        [1, 0],
        [-2, -1],
        [1, 2],
      ],
    },
    {
      from: 3,
      to: 0,
      jlstz: [
        [0, 0],
        [-1, 0],
        [-1, -1],
        [0, 2],
        [-1, 2],
      ],
      i: [
        [0, 0],
        [1, 0],
        [-2, 0],
        [1, -2],
        [-2, 1],
      ],
    },
    {
      from: 0,
      to: 3,
      jlstz: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, -2],
        [1, -2],
      ],
      i: [
        [0, 0],
        [-1, 0],
        [2, 0],
        [-1, 2],
        [2, -1],
      ],
    },
  ] as const;

  it.each(cases)(
    "matches the JLSTZ table for $from>$to",
    ({ from, to, jlstz }) => {
      expect(getWallKickTests("T", from, to)).toEqual(
        jlstz.map(([x, y]) => ({ x, y })),
      );
    },
  );

  it.each(cases)("matches the I table for $from>$to", ({ from, to, i }) => {
    expect(getWallKickTests("I", from, to)).toEqual(
      i.map(([x, y]) => ({ x, y })),
    );
  });

  it("falls through a blocked first kick and rejects a rotation when all kicks fail", () => {
    const board = createBoard().map((row) => [...row]);
    board[0]![5] = "I";
    expect(tryRotateWithWallKicks(board, createPiece("T"), 1)).toMatchObject({
      rotation: 1,
      x: 2,
      y: 0,
    });

    const blockedBoard = createBoard().map((row) =>
      row.map(() => "I" as const),
    );
    expect(
      tryRotateWithWallKicks(blockedBoard, createPiece("T"), 1),
    ).toBeNull();
  });
});
