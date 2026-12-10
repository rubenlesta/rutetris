import { getPieceCells } from "../core/pieces";
import type { PieceId } from "../core/pieces";
import type { GamePhase, GameSnapshot } from "../core/game";
import type { InputAction } from "../input/bindings";
import { formatKeyCode } from "../input/key-format";
import { t, type Locale, type MessageKey } from "../i18n";
import type { Settings } from "../settings/model";
import type { DisplayMode } from "../settings/model";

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
  private readonly modeTag: HTMLElement;
  private readonly rendererNotice: HTMLElement;
  private lastPhase: GamePhase | null = null;
  private lastLocale: Locale | null = null;
  private lastHeld: PieceId | null | undefined;
  private lastNext: string | null = null;
  private lastBindings = "";
  private lastPalette = "";

  constructor(private readonly document: Document = window.document) {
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
    this.modeTag = requiredElement(document, "mode-tag");
    this.rendererNotice = requiredElement(document, "renderer-notice");
    this.startButton = requiredElement(document, "start-button");
    this.resumeButton = requiredElement(document, "resume-button");
  }

  update(state: GameSnapshot, highScore: number, settings: Settings): void {
    if (this.lastLocale !== settings.locale) {
      this.lastLocale = settings.locale;
      this.applyTranslations(settings.locale);
      this.lastPhase = null;
      this.lastBindings = "";
      this.lastPalette = "";
    }

    const localeCode = settings.locale === "es" ? "es-ES" : "en-US";
    this.scoreElement.textContent = state.score.toLocaleString(localeCode);
    this.levelElement.textContent = String(state.level);
    this.linesElement.textContent = String(state.lines);
    this.highScoreElement.textContent = highScore.toLocaleString(localeCode);

    const paletteKey = JSON.stringify(settings.pieceColors);
    const previewsChanged =
      this.lastHeld !== state.held ||
      this.lastNext !== state.next.join(",") ||
      this.lastPalette !== paletteKey;
    if (previewsChanged) {
      this.renderPreview(this.heldElement, state.held, settings);
      state.next.forEach((id, index) => {
        const element = this.nextElements[index];
        if (element) this.renderPreview(element, id, settings);
      });
      this.lastHeld = state.held;
      this.lastNext = state.next.join(",");
      this.lastPalette = paletteKey;
    }

    const bindingsKey = JSON.stringify(settings.keyBindings);
    if (this.lastBindings !== bindingsKey) {
      this.renderControlBindings(settings);
      this.lastBindings = bindingsKey;
    }
    this.updateOverlay(state, settings.locale);
  }

  applyTranslations(locale: Locale): void {
    this.document.documentElement.lang = locale;
    for (const element of this.document.querySelectorAll<HTMLElement>(
      "[data-i18n]",
    )) {
      const key = element.dataset.i18n as MessageKey;
      element.textContent = t(locale, key);
    }
    for (const element of this.document.querySelectorAll<HTMLElement>(
      "[data-i18n-aria]",
    )) {
      const key = element.dataset.i18nAria as MessageKey;
      element.setAttribute("aria-label", t(locale, key));
    }
    if (!this.rendererNotice.hidden) {
      this.rendererNotice.textContent = t(locale, "renderer.fallback");
    }
  }

  setRendererMode(mode: DisplayMode, locale: Locale): void {
    this.modeTag.textContent = t(locale, `mode.${mode}`);
  }

  announceRendererFallback(locale: Locale): void {
    this.rendererNotice.textContent = t(locale, "renderer.fallback");
    this.rendererNotice.hidden = false;
  }

  clearRendererNotice(): void {
    this.rendererNotice.hidden = true;
    this.rendererNotice.textContent = "";
  }

  private updateOverlay(state: GameSnapshot, locale: Locale): void {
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
        this.overlayTitle.textContent = t(locale, "overlay.readyTitle");
        this.overlayMessage.textContent = t(locale, "overlay.readyMessage");
        this.startButton.textContent = t(locale, "overlay.start");
        break;
      case "paused":
        this.overlayTitle.textContent = t(locale, "overlay.pausedTitle");
        this.overlayMessage.textContent = t(locale, "overlay.pausedMessage");
        this.resumeButton.textContent = t(locale, "overlay.resume");
        break;
      case "gameOver":
        this.overlayTitle.textContent = t(locale, "overlay.gameOverTitle");
        this.overlayMessage.textContent = t(
          locale,
          state.gameOverReason === "lockOut"
            ? "overlay.gameOverLockOut"
            : "overlay.gameOverBlockOut",
        );
        this.startButton.textContent = t(locale, "overlay.restart");
        break;
    }
  }

  private renderControlBindings(settings: Settings): void {
    for (const element of this.document.querySelectorAll<HTMLElement>(
      "[data-binding-action]",
    )) {
      const action = element.dataset.bindingAction as InputAction;
      const code = settings.keyBindings[action]?.[0];
      element.textContent = code ? formatKeyCode(code, settings.locale) : "";
    }
  }

  private renderPreview(
    container: HTMLElement,
    id: PieceId | null,
    settings: Settings,
  ): void {
    container.replaceChildren();
    container.classList.toggle("empty-preview", id === null);
    container.setAttribute(
      "aria-label",
      id
        ? t(settings.locale, "preview.piece", { id })
        : t(settings.locale, "preview.empty"),
    );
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
      block.style.setProperty("--piece-color", settings.pieceColors[id]);
      block.style.gridColumnStart = String(cell.x - minX + 1);
      block.style.gridRowStart = String(cell.y - minY + 1);
      container.append(block);
    }
  }
}
