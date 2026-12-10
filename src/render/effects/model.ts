import { BOARD_WIDTH, HIDDEN_ROWS, VISIBLE_ROWS } from "../../core/board";
import type { GameEvent, LinesClearedEvent } from "../../core/events";
import { PIECE_IDS, type Piece, type PieceId } from "../../core/pieces";
import type { MessageKey } from "../../i18n";

export const MAX_PARTICLES = 300;
const FLASH_INTERVAL_MS = 334;

export type EffectIntensity = "off" | "reduced" | "full";

export interface EffectOptions {
  readonly intensity: EffectIntensity;
  readonly prefersReducedMotion: boolean;
}

interface TimedEffect {
  readonly type: string;
  elapsedMs: number;
  durationMs: number;
}

export interface RowDissolveEffect extends TimedEffect {
  readonly type: "rowDissolve";
  readonly rows: LinesClearedEvent["visualRows"];
  readonly count: LinesClearedEvent["count"];
  readonly pieceId: PieceId;
  readonly smoothOnly: boolean;
}

export interface FlashEffect extends TimedEffect {
  readonly type: "flash";
  readonly pieceId: PieceId;
  readonly strength: number;
}

export interface WaveEffect extends TimedEffect {
  readonly type: "wave";
  readonly x: number;
  readonly y: number;
  readonly pieceId: PieceId;
}

export interface RingEffect extends TimedEffect {
  readonly type: "ring";
  readonly x: number;
  readonly y: number;
  readonly radiusScale: number;
  readonly delayMs: number;
  readonly pieceId: PieceId;
}

export interface ParticleEffect extends TimedEffect {
  readonly type: "particle";
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  readonly size: number;
  pieceId: PieceId;
}

export interface FloatingTextEffect extends TimedEffect {
  readonly type: "floatingText";
  readonly key: MessageKey;
  readonly values: Readonly<Record<string, number | string>>;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly pieceId: PieceId;
}

export interface ShakeEffect extends TimedEffect {
  readonly type: "shake";
  readonly amplitude: number;
}

export interface LockFlashEffect extends TimedEffect {
  readonly type: "lockFlash";
  readonly piece: Piece;
}

export interface HardDropTrailEffect extends TimedEffect {
  readonly type: "hardDropTrail";
  readonly piece: Piece;
  readonly distance: number;
}

export type VisualEffect =
  | RowDissolveEffect
  | FlashEffect
  | WaveEffect
  | RingEffect
  | ParticleEffect
  | FloatingTextEffect
  | ShakeEffect
  | LockFlashEffect
  | HardDropTrailEffect;

export const DEFAULT_EFFECT_OPTIONS: EffectOptions = {
  intensity: "full",
  prefersReducedMotion: false,
};

export function effectOptionsFor(prefersReducedMotion: boolean): EffectOptions {
  return {
    intensity: prefersReducedMotion ? "reduced" : "full",
    prefersReducedMotion,
  };
}

export class EffectModel {
  private readonly active: VisualEffect[] = [];
  private readonly particlePool: ParticleEffect[] = [];
  private elapsedMs = 0;
  private lastFlashMs = Number.NEGATIVE_INFINITY;
  private options: EffectOptions;

  constructor(
    options: EffectOptions = DEFAULT_EFFECT_OPTIONS,
    private readonly random: () => number = Math.random,
  ) {
    this.options = options;
  }

  get effects(): readonly VisualEffect[] {
    return this.active;
  }

  get particleCount(): number {
    let count = 0;
    for (const effect of this.active) {
      if (effect.type === "particle") count += 1;
    }
    return count;
  }

  get pooledParticleCount(): number {
    return this.particlePool.length;
  }

  setOptions(options: EffectOptions): void {
    this.options = options;
    if (!this.isFullMotion()) {
      this.removeMotionEffects(options.intensity === "off");
    }
  }

  consume(event: GameEvent): void {
    if (this.options.intensity === "off") return;

    switch (event.type) {
      case "linesCleared":
        this.addLineClearEffects(event);
        break;
      case "pieceLocked":
        if (this.isFullMotion()) {
          this.active.push({
            type: "lockFlash",
            piece: event.piece,
            elapsedMs: 0,
            durationMs: 110,
          });
        }
        break;
      case "hardDrop":
        if (this.isFullMotion() && event.distance > 0) {
          this.active.push({
            type: "hardDropTrail",
            piece: event.piece,
            distance: event.distance,
            elapsedMs: 0,
            durationMs: 140,
          });
        }
        break;
      case "levelUp":
        this.addFloatingText(
          "effects.levelUp",
          { level: event.level },
          BOARD_WIDTH / 2,
          VISIBLE_ROWS / 2,
          0.58,
          "T",
          900,
        );
        break;
    }
  }

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError("deltaMs must be a finite non-negative number");
    }

    this.elapsedMs += deltaMs;
    for (let index = this.active.length - 1; index >= 0; index -= 1) {
      const effect = this.active[index]!;
      effect.elapsedMs += deltaMs;

      if (effect.type === "particle" && effect.elapsedMs < effect.durationMs) {
        const seconds = deltaMs / 1000;
        effect.x += effect.velocityX * seconds;
        effect.y += effect.velocityY * seconds;
        effect.velocityY += 12 * seconds;
      }

      if (effect.elapsedMs >= effect.durationMs) {
        this.active.splice(index, 1);
        if (effect.type === "particle") this.particlePool.push(effect);
      }
    }
  }

  private addLineClearEffects(event: LinesClearedEvent): void {
    const firstCell = event.visualRows[0]?.cells[0];
    if (!firstCell) throw new Error("Line-clear event has no visual row data");

    const visibleRows = event.rows.map((row) =>
      Math.max(0, Math.min(VISIBLE_ROWS - 1, row - HIDDEN_ROWS)),
    );
    const centerY =
      visibleRows.reduce((total, row) => total + row + 0.5, 0) /
      visibleRows.length;
    const textCenterY = Math.max(
      event.count === 4 ? 5.5 : 3.5,
      Math.min(
        event.count === 4 ? VISIBLE_ROWS - 5.5 : VISIBLE_ROWS - 3.5,
        centerY,
      ),
    );
    const reducedMotion = !this.isFullMotion();

    this.active.push({
      type: "rowDissolve",
      rows: event.visualRows,
      count: event.count,
      pieceId: firstCell,
      smoothOnly: reducedMotion,
      elapsedMs: 0,
      durationMs: reducedMotion ? 520 : 390,
    });

    this.addFloatingText(
      "effects.points",
      { points: event.points },
      BOARD_WIDTH / 2,
      textCenterY,
      0.52,
      firstCell,
      920,
    );
    if (event.combo > 0) {
      this.addFloatingText(
        "effects.combo",
        { combo: event.combo },
        BOARD_WIDTH / 2,
        textCenterY - 2.5,
        0.42,
        firstCell,
        1050,
      );
    }
    if (event.backToBackBonus) {
      this.addFloatingText(
        "effects.backToBack",
        {},
        BOARD_WIDTH / 2,
        textCenterY - 5,
        0.36,
        firstCell,
        1050,
      );
    }
    if (event.count === 4) {
      this.addFloatingText(
        "effects.tetris",
        {},
        BOARD_WIDTH / 2,
        textCenterY + 3,
        1.18,
        firstCell,
        1150,
      );
    }

    if (reducedMotion) return;

    if (
      event.count >= 2 &&
      this.elapsedMs - this.lastFlashMs >= FLASH_INTERVAL_MS
    ) {
      this.active.push({
        type: "flash",
        pieceId: firstCell,
        strength: event.count === 4 ? 0.34 : event.count === 3 ? 0.24 : 0.14,
        elapsedMs: 0,
        durationMs: 220,
      });
      this.lastFlashMs = this.elapsedMs;
    }
    if (event.count >= 3) {
      this.active.push({
        type: "wave",
        x: BOARD_WIDTH / 2,
        y: centerY,
        pieceId: firstCell,
        elapsedMs: 0,
        durationMs: 520,
      });
      this.active.push({
        type: "shake",
        amplitude: event.count === 4 ? 5 : 2,
        elapsedMs: 0,
        durationMs: event.count === 4 ? 330 : 230,
      });
    }
    if (event.count === 4) {
      for (const [radiusScale, delayMs] of [
        [0.72, 0],
        [1.12, 100],
      ] as const) {
        this.active.push({
          type: "ring",
          x: BOARD_WIDTH / 2,
          y: centerY,
          radiusScale,
          delayMs,
          pieceId: firstCell,
          elapsedMs: 0,
          durationMs: 620,
        });
      }
    }

    const particleCounts = [0, 8, 20, 44, 96] as const;
    this.addParticles(
      particleCounts[event.count],
      visibleRows,
      event.visualRows,
    );
  }

  private addFloatingText(
    key: MessageKey,
    values: Readonly<Record<string, number | string>>,
    x: number,
    y: number,
    scale: number,
    pieceId: PieceId,
    durationMs: number,
  ): void {
    this.active.push({
      type: "floatingText",
      key,
      values,
      x,
      y,
      scale,
      pieceId,
      elapsedMs: 0,
      durationMs,
    });
  }

  private addParticles(
    count: number,
    rows: readonly number[],
    visualRows: LinesClearedEvent["visualRows"],
  ): void {
    const available = Math.max(0, MAX_PARTICLES - this.particleCount);
    const pieceIds = [...new Set(visualRows.flatMap((row) => row.cells))];

    for (let index = 0; index < Math.min(count, available); index += 1) {
      const particle = this.particlePool.pop() ?? this.createParticle();
      const rowIndex = Math.floor(this.sample() * rows.length);
      const pieceIndex = Math.floor(this.sample() * pieceIds.length);
      particle.x = this.sample() * BOARD_WIDTH;
      particle.y = rows[rowIndex]! + 0.5;
      particle.velocityX = (this.sample() - 0.5) * 7;
      particle.velocityY = -2 - this.sample() * 5;
      particle.pieceId = pieceIds[pieceIndex]!;
      particle.elapsedMs = 0;
      particle.durationMs = 420 + this.sample() * 440;
      this.active.push(particle);
    }
  }

  private createParticle(): ParticleEffect {
    return {
      type: "particle",
      x: 0,
      y: 0,
      velocityX: 0,
      velocityY: 0,
      size: 0.025 + this.sample() * 0.035,
      pieceId: PIECE_IDS[0],
      elapsedMs: 0,
      durationMs: 1,
    };
  }

  private sample(): number {
    const value = this.random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new RangeError("RNG must return a finite value in [0, 1)");
    }
    return value;
  }

  private isFullMotion(): boolean {
    return (
      this.options.intensity === "full" && !this.options.prefersReducedMotion
    );
  }

  private removeMotionEffects(removeAll: boolean): void {
    for (let index = this.active.length - 1; index >= 0; index -= 1) {
      const effect = this.active[index]!;
      const keep =
        !removeAll &&
        (effect.type === "rowDissolve" || effect.type === "floatingText");
      if (keep) continue;

      this.active.splice(index, 1);
      if (effect.type === "particle") this.particlePool.push(effect);
    }
  }
}
