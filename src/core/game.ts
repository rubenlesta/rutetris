import { SevenBag, type RandomSource } from "./bag";
import {
  canPlace,
  clearLines,
  createBoard,
  getGhostPiece,
  isLockOut,
  placePiece,
  type Board,
} from "./board";
import type { GameEvent, LinesClearedEvent } from "./events";
import { createPiece, type Piece, type PieceId } from "./pieces";
import { tryRotateWithWallKicks } from "./srs";

export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;
export const NEXT_QUEUE_SIZE = 5;

export type GamePhase = "ready" | "playing" | "paused" | "gameOver";
export type GameOverReason = "blockOut" | "lockOut";

export interface GameSnapshot {
  readonly phase: GamePhase;
  readonly board: Board;
  readonly active: Piece | null;
  readonly held: PieceId | null;
  readonly holdUsed: boolean;
  readonly next: readonly PieceId[];
  readonly score: number;
  readonly lines: number;
  readonly level: number;
  readonly combo: number;
  readonly backToBack: boolean;
  readonly lockElapsedMs: number;
  readonly lockResets: number;
  readonly gameOverReason: GameOverReason | null;
}

export interface ClearScore {
  readonly points: number;
  readonly combo: number;
  readonly backToBack: boolean;
}

const LINE_POINTS = [0, 100, 300, 500, 800] as const;

export function levelForLines(lines: number): number {
  if (!Number.isInteger(lines) || lines < 0) {
    throw new RangeError("lines must be a non-negative integer");
  }
  return Math.floor(lines / 10) + 1;
}

export function scoreClear(
  linesCleared: number,
  level: number,
  combo: number,
  backToBack: boolean,
): ClearScore {
  if (!Number.isInteger(linesCleared) || linesCleared < 0 || linesCleared > 4) {
    throw new RangeError("linesCleared must be an integer from 0 to 4");
  }
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError("level must be a positive integer");
  }

  if (linesCleared === 0) {
    return { points: 0, combo: -1, backToBack };
  }

  const isTetris = linesCleared === 4;
  const nextCombo = combo + 1;
  const basePoints = LINE_POINTS[linesCleared]!;
  const difficultClearMultiplier = isTetris && backToBack ? 1.5 : 1;

  return {
    points:
      basePoints * level * difficultClearMultiplier + 50 * nextCombo * level,
    combo: nextCombo,
    backToBack: isTetris,
  };
}

export function gravityIntervalMs(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError("level must be a positive integer");
  }
  const base = Math.max(0.001, 0.8 - (level - 1) * 0.007);
  return Math.max(1, 1000 * base ** (level - 1));
}

export class Game {
  private readonly bag: SevenBag;
  private board: Board = createBoard();
  private phase: GamePhase = "ready";
  private active: Piece | null = null;
  private held: PieceId | null = null;
  private holdUsed = false;
  private next: PieceId[] = [];
  private score = 0;
  private lines = 0;
  private combo = -1;
  private backToBack = false;
  private lockElapsedMs = 0;
  private lockResets = 0;
  private gravityElapsedMs = 0;
  private gameOverReason: GameOverReason | null = null;
  private events: GameEvent[] = [];

  constructor(random: RandomSource = Math.random) {
    this.bag = new SevenBag(random);
  }

  get state(): GameSnapshot {
    return Object.freeze({
      phase: this.phase,
      board: Object.freeze(this.board.map((row) => Object.freeze([...row]))),
      active: this.active ? Object.freeze({ ...this.active }) : null,
      held: this.held,
      holdUsed: this.holdUsed,
      next: Object.freeze([...this.next]),
      score: this.score,
      lines: this.lines,
      level: this.level,
      combo: this.combo,
      backToBack: this.backToBack,
      lockElapsedMs: this.lockElapsedMs,
      lockResets: this.lockResets,
      gameOverReason: this.gameOverReason,
    });
  }

  get level(): number {
    return levelForLines(this.lines);
  }

  start(): void {
    this.board = createBoard();
    this.phase = "playing";
    this.active = null;
    this.held = null;
    this.holdUsed = false;
    this.next = [];
    this.score = 0;
    this.lines = 0;
    this.combo = -1;
    this.backToBack = false;
    this.lockElapsedMs = 0;
    this.lockResets = 0;
    this.gravityElapsedMs = 0;
    this.gameOverReason = null;
    this.events = [];
    this.fillQueue();
    this.spawnNext();
  }

  pause(): void {
    if (this.phase === "playing") this.phase = "paused";
  }

  resume(): void {
    if (this.phase === "paused") this.phase = "playing";
  }

  move(horizontal: -1 | 1): boolean {
    if (this.phase !== "playing" || !this.active) return false;
    const wasGrounded = !this.canMoveDown(this.active);
    const candidate = { ...this.active, x: this.active.x + horizontal };
    if (!canPlace(this.board, candidate)) return false;
    this.active = candidate;
    this.resetLockDelayIfEligible(wasGrounded);
    return true;
  }

  rotate(direction: -1 | 1): boolean {
    if (this.phase !== "playing" || !this.active) return false;
    const wasGrounded = !this.canMoveDown(this.active);
    const candidate = tryRotateWithWallKicks(
      this.board,
      this.active,
      direction,
    );
    if (!candidate) return false;
    this.active = candidate;
    this.resetLockDelayIfEligible(wasGrounded);
    return true;
  }

  softDrop(): boolean {
    if (this.phase !== "playing" || !this.active) return false;
    const candidate = { ...this.active, y: this.active.y + 1 };
    if (!canPlace(this.board, candidate)) {
      this.lockElapsedMs = 0;
      return false;
    }
    this.active = candidate;
    this.score += 1;
    this.lockElapsedMs = 0;
    this.gravityElapsedMs = 0;
    return true;
  }

  hardDrop(): number {
    if (this.phase !== "playing" || !this.active) return 0;
    let distance = 0;
    let candidate = this.active;

    while (canPlace(this.board, { ...candidate, y: candidate.y + 1 })) {
      candidate = { ...candidate, y: candidate.y + 1 };
      distance += 1;
    }

    const pieceAtSpawn = this.active;
    this.active = candidate;
    this.score += distance * 2;
    if (distance > 0) {
      this.emit({
        type: "hardDrop",
        piece: pieceAtSpawn,
        distance,
      });
    }
    this.lockCurrentPiece();
    return distance;
  }

  consumeEvents(): readonly GameEvent[] {
    const events = this.events;
    this.events = [];
    return Object.freeze(events);
  }

  hold(): boolean {
    if (this.phase !== "playing" || !this.active || this.holdUsed) {
      return false;
    }

    const outgoing = this.active.id;
    if (this.held === null) {
      this.held = outgoing;
      this.spawnNext();
    } else {
      const incoming = this.held;
      this.held = outgoing;
      this.spawn(incoming);
    }

    this.holdUsed = true;
    this.lockElapsedMs = 0;
    this.lockResets = 0;
    this.gravityElapsedMs = 0;
    return true;
  }

  tick(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError("deltaMs must be a finite non-negative number");
    }
    if (this.phase !== "playing" || !this.active || deltaMs === 0) return;

    let remaining = deltaMs;
    while (this.phase === "playing" && this.active) {
      if (!this.canMoveDown(this.active)) {
        const untilLock = LOCK_DELAY_MS - this.lockElapsedMs;
        if (remaining < untilLock) {
          this.lockElapsedMs += remaining;
          break;
        }
        remaining -= untilLock;
        this.lockElapsedMs = LOCK_DELAY_MS;
        this.lockCurrentPiece();
        if (remaining === 0) break;
        continue;
      }

      const untilGravity =
        gravityIntervalMs(this.level) - this.gravityElapsedMs;
      if (remaining < untilGravity) {
        this.gravityElapsedMs += remaining;
        break;
      }

      remaining -= untilGravity;
      this.gravityElapsedMs = 0;
      const active = this.active;
      if (!active) break;
      const candidate: Piece = { ...active, y: active.y + 1 };
      if (canPlace(this.board, candidate)) {
        this.active = candidate;
      } else {
        this.lockElapsedMs = 0;
      }
      if (remaining === 0) break;
    }
  }

  getGhost(): Piece | null {
    if (this.phase !== "playing" || !this.active) return null;
    return getGhostPiece(this.board, this.active);
  }

  private fillQueue(): void {
    while (this.next.length < NEXT_QUEUE_SIZE) {
      this.next.push(this.bag.next());
    }
  }

  private spawnNext(): void {
    this.fillQueue();
    const id = this.next.shift();
    if (!id) throw new Error("Piece queue unexpectedly empty");
    this.spawn(id);
    this.fillQueue();
  }

  private spawn(id: PieceId): void {
    this.active = createPiece(id);
    this.lockElapsedMs = 0;
    this.lockResets = 0;
    this.gravityElapsedMs = 0;
    if (!canPlace(this.board, this.active)) {
      this.active = null;
      this.phase = "gameOver";
      this.gameOverReason = "blockOut";
    }
  }

  private canMoveDown(piece: Piece): boolean {
    return canPlace(this.board, { ...piece, y: piece.y + 1 });
  }

  private resetLockDelayIfEligible(wasGrounded: boolean): void {
    if (wasGrounded && this.lockResets < MAX_LOCK_RESETS) {
      this.lockElapsedMs = 0;
      this.lockResets += 1;
    }
  }

  private lockCurrentPiece(): void {
    const piece = this.active;
    if (!piece) return;

    this.board = placePiece(this.board, piece);
    this.active = null;
    this.emit({ type: "pieceLocked", piece });
    if (isLockOut(piece)) {
      this.phase = "gameOver";
      this.gameOverReason = "lockOut";
      return;
    }

    const levelBeforeClear = this.level;
    const cleared = clearLines(this.board);
    this.board = cleared.board;
    const hadBackToBack = this.backToBack;
    const result = scoreClear(
      cleared.linesCleared,
      this.level,
      this.combo,
      this.backToBack,
    );
    this.score += result.points;
    this.combo = result.combo;
    this.backToBack = result.backToBack;
    this.lines += cleared.linesCleared;
    if (cleared.linesCleared > 0) {
      this.emit({
        type: "linesCleared",
        rows: Object.freeze([...cleared.rows]),
        visualRows: Object.freeze(
          cleared.visualRows.map((row) =>
            Object.freeze({ ...row, cells: Object.freeze([...row.cells]) }),
          ),
        ),
        count: cleared.linesCleared as LinesClearedEvent["count"],
        combo: result.combo,
        backToBack: result.backToBack,
        backToBackBonus: cleared.linesCleared === 4 && hadBackToBack,
        level: levelBeforeClear,
        points: result.points,
      });
    }
    if (this.level > levelBeforeClear) {
      this.emit({ type: "levelUp", level: this.level });
    }
    this.holdUsed = false;
    this.spawnNext();
  }

  private emit(event: GameEvent): void {
    this.events.push(Object.freeze(event));
  }
}
