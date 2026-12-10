import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  HIDDEN_ROWS,
  VISIBLE_ROWS,
  getGhostPiece,
} from "../core/board";
import type { GameSnapshot } from "../core/game";
import { getPieceCells, type Piece } from "../core/pieces";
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

  render(state: GameSnapshot, settings: RenderSettings): void {
    const context = this.context;
    context.clearRect(0, 0, this.width, this.height);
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
}
