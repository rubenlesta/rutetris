import { getPieceCells } from "../core/pieces";
import type { PieceId } from "../core/pieces";
import type { GamePhase, GameSnapshot } from "../core/game";

function requiredElement<T extends HTMLElement>(
  document: Document,
  id: string,
): T {
  const element = document.querySelector<T>(`#${id}`);
  if (!element) {
    throw new Error(`Missing UI element: #${id}`);
  }
  return element;
}

export class GameUI {
  readonly startButton: HTMLButtonElement;
  readonly resumeButton: HTMLButtonElement;

  private readonly scoreElement: HTMLElement;
  private readonly levelElement: HTMLElement;
  private readonly linesElement: HTMLElement;
  private readonly highScoreElement: HTMLElement;
  private readonly heldElement: HTMLElement;
  private readonly nextElements: readonly HTMLElement[];
  private readonly overlay: HTMLElement;
  private readonly overlayTitle: HTMLElement;
  private readonly overlayMessage: HTMLElement;
  private lastPhase: GamePhase | null = null;
  private lastHeld: PieceId | null | undefined;
  private lastNext: string | null = null;

  constructor(document: Document = window.document) {
    this.scoreElement = requiredElement(document, "score");
    this.levelElement = requiredElement(document, "level");
    this.linesElement = requiredElement(document, "lines");
    this.highScoreElement = requiredElement(document, "high-score");
    this.heldElement = requiredElement(document, "hold-preview");
    this.nextElements = Array.from({ length: 5 }, (_, index) =>
      requiredElement(document, `next-${index + 1}`),
    );
    this.overlay = requiredElement(document, "game-overlay");
    this.overlayTitle = requiredElement(document, "overlay-title");
    this.overlayMessage = requiredElement(document, "overlay-message");
    this.startButton = requiredElement(document, "start-button");
    this.resumeButton = requiredElement(document, "resume-button");
  }

  update(state: GameSnapshot, highScore: number): void {
    this.scoreElement.textContent = state.score.toLocaleString("es-ES");
    this.levelElement.textContent = String(state.level);
    this.linesElement.textContent = String(state.lines);
    this.highScoreElement.textContent = highScore.toLocaleString("es-ES");

    if (this.lastHeld !== state.held) {
      this.renderPreview(this.heldElement, state.held);
      this.lastHeld = state.held;
    }

    const nextKey = state.next.join(",");
    if (this.lastNext !== nextKey) {
      state.next.forEach((id, index) => {
        const element = this.nextElements[index];
        if (element) this.renderPreview(element, id);
      });
      this.lastNext = nextKey;
    }

    this.updateOverlay(state);
  }

  private updateOverlay(state: GameSnapshot): void {
    if (this.lastPhase === state.phase) return;
    this.lastPhase = state.phase;

    if (state.phase === "playing") {
      this.overlay.hidden = true;
      return;
    }

    this.overlay.hidden = false;
    this.startButton.hidden = state.phase === "paused";
    this.resumeButton.hidden = state.phase !== "paused";

    switch (state.phase) {
      case "ready":
        this.overlayTitle.textContent = "Rutetris";
        this.overlayMessage.textContent =
          "Alinea los bloques y completa filas para puntuar.";
        this.startButton.textContent = "Empezar";
        break;
      case "paused":
        this.overlayTitle.textContent = "Pausa";
        this.overlayMessage.textContent = "La partida está en pausa.";
        break;
      case "gameOver":
        this.overlayTitle.textContent = "Fin de partida";
        this.overlayMessage.textContent =
          state.gameOverReason === "lockOut"
            ? "La pieza quedó bloqueada sobre el área visible."
            : "No hay espacio para la siguiente pieza.";
        this.startButton.textContent = "Volver a jugar";
        break;
    }
  }

  private renderPreview(container: HTMLElement, id: PieceId | null): void {
    container.replaceChildren();
    container.classList.toggle("empty-preview", id === null);
    container.setAttribute("aria-label", id ? `Pieza ${id}` : "Vacío");
    if (!id) {
      container.textContent = "—";
      return;
    }

    const cells = getPieceCells({ id, rotation: 0, x: 0, y: 0 });
    const minX = Math.min(...cells.map(({ x }) => x));
    const minY = Math.min(...cells.map(({ y }) => y));
    for (const cell of cells) {
      const block = container.ownerDocument.createElement("span");
      block.className = `preview-block piece-${id}`;
      block.style.gridColumnStart = String(cell.x - minX + 1);
      block.style.gridRowStart = String(cell.y - minY + 1);
      container.append(block);
    }
  }
}
