import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  HIDDEN_ROWS,
  VISIBLE_ROWS,
  getGhostPiece,
} from "../core/board";
import type { GameSnapshot } from "../core/game";
import { getPieceCells, type Piece } from "../core/pieces";
import { t } from "../i18n";
import type {
  FlashEffect,
  FloatingTextEffect,
  HardDropTrailEffect,
  LockFlashEffect,
  ParticleEffect,
  RingEffect,
  RowDissolveEffect,
  VisualEffect,
  WaveEffect,
} from "./effects/model";
import type { Renderer, RenderSettings } from "./renderer";

export class Canvas2DRenderer implements Renderer {
  private readonly context: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private cellSize = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is unavailable");
    this.context = context;
  }

  resize(): void {
    const bounds = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, bounds.width);
    this.height = Math.max(1, bounds.height);
    this.pixelRatio = Math.max(1, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.pixelRatio);
    this.canvas.height = Math.round(this.height * this.pixelRatio);
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);

    this.cellSize = Math.min(
      this.width / BOARD_WIDTH,
      this.height / VISIBLE_ROWS,
    );
    this.offsetX = (this.width - BOARD_WIDTH * this.cellSize) / 2;
    this.offsetY = (this.height - VISIBLE_ROWS * this.cellSize) / 2;
  }

  render(
    state: GameSnapshot,
    settings: RenderSettings,
    effects: readonly VisualEffect[] = [],
  ): void {
    const context = this.context;
    context.clearRect(0, 0, this.width, this.height);
    context.save();
    const shake = this.shakeOffset(effects);
    context.translate(shake.x, shake.y);
    context.fillStyle = settings.backgroundColor;
    context.fillRect(0, 0, this.width, this.height);
    this.drawGrid(settings.gridColor);

    for (let y = HIDDEN_ROWS; y < BOARD_HEIGHT; y += 1) {
      for (let x = 0; x < BOARD_WIDTH; x += 1) {
        const id = state.board[y]?.[x];
        if (id) this.drawCell(x, y - HIDDEN_ROWS, settings.pieceColors[id], 1);
      }
    }

    if (state.phase === "playing" && state.active) {
      const ghost = getGhostPiece(state.board, state.active);
      this.drawPiece(ghost, settings, 0.22);
      this.drawPiece(state.active, settings, 1);
    }

    for (const effect of effects) {
      switch (effect.type) {
        case "rowDissolve":
          this.drawRowDissolve(effect, settings);
          break;
        case "wave":
          this.drawWave(effect, settings);
          break;
        case "ring":
          this.drawRing(effect, settings);
          break;
        case "particle":
          this.drawParticle(effect, settings);
          break;
        case "lockFlash":
          this.drawLockFlash(effect, settings);
          break;
        case "hardDropTrail":
          this.drawHardDropTrail(effect, settings);
          break;
        case "flash":
        case "floatingText":
        case "shake":
          break;
      }
    }

    for (const effect of effects) {
      if (effect.type === "flash") this.drawFlash(effect, settings);
    }
    for (const effect of effects) {
      if (effect.type === "floatingText")
        this.drawFloatingText(effect, settings);
    }
    context.restore();
  }

  dispose(): void {
    this.canvas.width = 0;
    this.canvas.height = 0;
  }

  private drawGrid(color: string): void {
    const context = this.context;
    const boardWidth = BOARD_WIDTH * this.cellSize;
    const boardHeight = VISIBLE_ROWS * this.cellSize;
    context.fillStyle = color;
    context.globalAlpha = 0.2;
    context.fillRect(this.offsetX, this.offsetY, boardWidth, boardHeight);
    context.globalAlpha = 1;
    context.strokeStyle = color;
    context.lineWidth = 1;

    for (let column = 0; column <= BOARD_WIDTH; column += 1) {
      const x = this.offsetX + column * this.cellSize;
      context.beginPath();
      context.moveTo(x, this.offsetY);
      context.lineTo(x, this.offsetY + boardHeight);
      context.stroke();
    }
    for (let row = 0; row <= VISIBLE_ROWS; row += 1) {
      const y = this.offsetY + row * this.cellSize;
      context.beginPath();
      context.moveTo(this.offsetX, y);
      context.lineTo(this.offsetX + boardWidth, y);
      context.stroke();
    }
  }

  private drawPiece(
    piece: Piece,
    settings: RenderSettings,
    opacity: number,
  ): void {
    const { id } = piece;
    for (const cell of getPieceCells(piece)) {
      const visibleY = cell.y - HIDDEN_ROWS;
      if (visibleY < 0 || visibleY >= VISIBLE_ROWS) continue;
      this.drawCell(cell.x, visibleY, settings.pieceColors[id], opacity);
    }
  }

  private drawCell(x: number, y: number, color: string, opacity: number): void {
    if (x < 0 || x >= BOARD_WIDTH) return;
    const inset = Math.max(1, this.cellSize * 0.055);
    const left = this.offsetX + x * this.cellSize + inset;
    const top = this.offsetY + y * this.cellSize + inset;
    const size = this.cellSize - inset * 2;

    this.context.globalAlpha = opacity;
    this.context.fillStyle = color;
    this.context.fillRect(left, top, size, size);
    this.context.strokeStyle = "rgba(255, 255, 255, 0.28)";
    this.context.lineWidth = Math.max(1, this.cellSize * 0.035);
    this.context.strokeRect(left, top, size, size);
    this.context.globalAlpha = 1;
  }

  private shakeOffset(effects: readonly VisualEffect[]): {
    x: number;
    y: number;
  } {
    let x = 0;
    let y = 0;
    for (const effect of effects) {
      if (effect.type !== "shake") continue;
      const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
      const envelope = 1 - progress;
      const phase = effect.elapsedMs * 0.075;
      x += Math.sin(phase) * effect.amplitude * envelope;
      y += Math.cos(phase * 1.3) * effect.amplitude * 0.55 * envelope;
    }
    return { x, y };
  }

  private drawRowDissolve(
    effect: RowDissolveEffect,
    settings: RenderSettings,
  ): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    const opacity = (1 - progress) * Math.min(1, 0.58 + effect.count * 0.1);
    for (const row of effect.rows) {
      const y = row.row - HIDDEN_ROWS;
      if (y < 0 || y >= VISIBLE_ROWS) continue;
      row.cells.forEach((id, x) => {
        this.drawCell(x, y, settings.pieceColors[id], opacity);
      });

      if (!effect.smoothOnly) {
        const sweepX = this.offsetX + progress * BOARD_WIDTH * this.cellSize;
        this.context.globalAlpha = 1 - progress;
        this.context.strokeStyle = settings.pieceColors[effect.pieceId];
        this.context.lineWidth = Math.max(2, this.cellSize * 0.16);
        this.context.beginPath();
        this.context.moveTo(sweepX, this.offsetY + (y + 0.5) * this.cellSize);
        this.context.lineTo(
          sweepX + this.cellSize * 0.45,
          this.offsetY + (y + 0.5) * this.cellSize,
        );
        this.context.stroke();
        this.context.globalAlpha = 1;
      }
    }
  }

  private drawFlash(effect: FlashEffect, settings: RenderSettings): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    this.context.globalAlpha = Math.sin(progress * Math.PI) * effect.strength;
    this.context.fillStyle = settings.pieceColors[effect.pieceId];
    this.context.fillRect(
      this.offsetX,
      this.offsetY,
      BOARD_WIDTH * this.cellSize,
      VISIBLE_ROWS * this.cellSize,
    );
    this.context.globalAlpha = 1;
  }

  private drawWave(effect: WaveEffect, settings: RenderSettings): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    this.drawExpandingCircle(
      effect.x,
      effect.y,
      progress * BOARD_WIDTH * 1.2,
      settings.pieceColors[effect.pieceId],
      1 - progress,
    );
  }

  private drawRing(effect: RingEffect, settings: RenderSettings): void {
    const elapsed = effect.elapsedMs - effect.delayMs;
    if (elapsed < 0) return;
    const progress = Math.min(1, elapsed / effect.durationMs);
    this.drawExpandingCircle(
      effect.x,
      effect.y,
      progress * BOARD_WIDTH * effect.radiusScale,
      settings.pieceColors[effect.pieceId],
      1 - progress,
    );
  }

  private drawExpandingCircle(
    x: number,
    y: number,
    radiusInCells: number,
    color: string,
    opacity: number,
  ): void {
    this.context.globalAlpha = opacity;
    this.context.strokeStyle = color;
    this.context.lineWidth = Math.max(1.5, this.cellSize * 0.07);
    this.context.beginPath();
    this.context.arc(
      this.offsetX + x * this.cellSize,
      this.offsetY + y * this.cellSize,
      radiusInCells * this.cellSize,
      0,
      Math.PI * 2,
    );
    this.context.stroke();
    this.context.globalAlpha = 1;
  }

  private drawParticle(effect: ParticleEffect, settings: RenderSettings): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    this.context.globalAlpha = 1 - progress;
    this.context.fillStyle = settings.pieceColors[effect.pieceId];
    this.context.beginPath();
    this.context.arc(
      this.offsetX + effect.x * this.cellSize,
      this.offsetY + effect.y * this.cellSize,
      effect.size * this.cellSize,
      0,
      Math.PI * 2,
    );
    this.context.fill();
    this.context.globalAlpha = 1;
  }

  private drawFloatingText(
    effect: FloatingTextEffect,
    settings: RenderSettings,
  ): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    const text = t(settings.locale, effect.key, effect.values);
    this.context.globalAlpha = Math.min(1, (1 - progress) * 1.6);
    this.context.fillStyle = settings.pieceColors[effect.pieceId];
    this.context.font = `700 ${Math.max(11, this.cellSize * effect.scale)}px ui-sans-serif, system-ui, sans-serif`;
    this.context.textAlign = "center";
    this.context.textBaseline = "middle";
    this.context.fillText(
      text,
      this.offsetX + effect.x * this.cellSize,
      this.offsetY + (effect.y - progress * 1.5) * this.cellSize,
      BOARD_WIDTH * this.cellSize,
    );
    this.context.globalAlpha = 1;
  }

  private drawLockFlash(
    effect: LockFlashEffect,
    settings: RenderSettings,
  ): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    const opacity = Math.sin(progress * Math.PI) * 0.8;
    for (const cell of getPieceCells(effect.piece)) {
      this.drawCell(
        cell.x,
        cell.y - HIDDEN_ROWS,
        settings.pieceColors[effect.piece.id],
        opacity,
      );
    }
  }

  private drawHardDropTrail(
    effect: HardDropTrailEffect,
    settings: RenderSettings,
  ): void {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    this.context.globalAlpha = 1 - progress;
    this.context.strokeStyle = settings.pieceColors[effect.piece.id];
    this.context.lineWidth = Math.max(1.5, this.cellSize * 0.07);
    this.context.lineCap = "round";

    for (const cell of getPieceCells(effect.piece)) {
      const visibleY = cell.y - HIDDEN_ROWS;
      if (visibleY + effect.distance < 0 || visibleY >= VISIBLE_ROWS) continue;
      const x = this.offsetX + (cell.x + 0.5) * this.cellSize;
      this.context.beginPath();
      this.context.moveTo(x, this.offsetY + visibleY * this.cellSize);
      this.context.lineTo(
        x,
        this.offsetY + (visibleY + effect.distance) * this.cellSize,
      );
      this.context.stroke();
    }
    this.context.globalAlpha = 1;
  }
}
