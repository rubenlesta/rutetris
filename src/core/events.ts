import type { PieceId, Piece } from "./pieces";

export interface ClearedRow {
  readonly row: number;
  readonly cells: readonly PieceId[];
}

export interface LinesClearedEvent {
  readonly type: "linesCleared";
  readonly rows: readonly number[];
  readonly visualRows: readonly ClearedRow[];
  readonly count: 1 | 2 | 3 | 4;
  readonly combo: number;
  readonly backToBack: boolean;
  readonly backToBackBonus: boolean;
  readonly level: number;
  readonly points: number;
}

export interface PieceLockedEvent {
  readonly type: "pieceLocked";
  readonly piece: Piece;
}

export interface HardDropEvent {
  readonly type: "hardDrop";
  readonly piece: Piece;
  readonly distance: number;
}

export interface LevelUpEvent {
  readonly type: "levelUp";
  readonly level: number;
}

export type GameEvent =
  LinesClearedEvent | PieceLockedEvent | HardDropEvent | LevelUpEvent;
