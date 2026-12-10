import type { Game } from "../core/game";
import {
  DEFAULT_KEY_BINDINGS,
  type InputAction,
  type KeyBindings,
} from "./bindings";

export { DEFAULT_KEY_BINDINGS } from "./bindings";
export type { InputAction, KeyBindings } from "./bindings";

export interface KeyboardSettings {
  readonly dasMs: number;
  readonly arrMs: number;
  readonly bindings: KeyBindings;
}

interface RepeatState {
  elapsedMs: number;
  nextRepeatMs: number;
}

const REPEATABLE_ACTIONS: ReadonlySet<InputAction> = new Set([
  "left",
  "right",
  "softDrop",
]);

export class KeyboardInput {
  private readonly pressed = new Set<string>();
  private readonly repeatStates = new Map<string, RepeatState>();
  private bindings: KeyBindings;
  private readonly target: Window | null;
  private dasMs: number;
  private arrMs: number;
  private enabled = true;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.keyDown(event.code)) event.preventDefault();
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keyUp(event.code);
  };

  constructor(
    private readonly game: Game,
    settings: Partial<KeyboardSettings> = {},
    target: Window | null = typeof window === "undefined" ? null : window,
    private readonly onAction?: (action: InputAction) => void,
  ) {
    this.bindings = settings.bindings ?? DEFAULT_KEY_BINDINGS;
    this.dasMs = this.validateInterval(settings.dasMs ?? 150, "DAS");
    this.arrMs = this.validateInterval(settings.arrMs ?? 40, "ARR");
    this.target = target;
    this.target?.addEventListener("keydown", this.onKeyDown);
    this.target?.addEventListener("keyup", this.onKeyUp);
    this.target?.addEventListener("blur", this.clear);
  }

  keyDown(code: string): boolean {
    if (!this.enabled) return false;
    const action = this.actionFor(code);
    if (!action) return false;
    if (this.pressed.has(code)) return true;

    this.pressed.add(code);
    this.perform(action);
    if (REPEATABLE_ACTIONS.has(action)) {
      this.repeatStates.set(code, {
        elapsedMs: 0,
        nextRepeatMs: action === "softDrop" ? this.arrMs : this.dasMs,
      });
    }
    return true;
  }

  keyUp(code: string): void {
    this.pressed.delete(code);
    this.repeatStates.delete(code);
  }

  updateSettings(settings: KeyboardSettings): void {
    this.bindings = settings.bindings;
    this.dasMs = this.validateInterval(settings.dasMs, "DAS");
    this.arrMs = this.validateInterval(settings.arrMs, "ARR");
    this.clear();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.clear();
  }

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError("deltaMs must be a finite non-negative number");
    }

    for (const [code, repeat] of this.repeatStates) {
      const action = this.actionFor(code);
      if (!action) continue;

      repeat.elapsedMs += deltaMs;
      while (repeat.elapsedMs >= repeat.nextRepeatMs) {
        this.perform(action);
        repeat.nextRepeatMs += this.arrMs;
      }
    }
  }

  dispose(): void {
    this.target?.removeEventListener("keydown", this.onKeyDown);
    this.target?.removeEventListener("keyup", this.onKeyUp);
    this.target?.removeEventListener("blur", this.clear);
    this.clear();
  }

  private readonly clear = (): void => {
    this.pressed.clear();
    this.repeatStates.clear();
  };

  private actionFor(code: string): InputAction | undefined {
    return (Object.keys(this.bindings) as InputAction[]).find((action) =>
      this.bindings[action].includes(code),
    );
  }

  private perform(action: InputAction): void {
    switch (action) {
      case "left":
        if (this.game.move(-1)) this.onAction?.(action);
        break;
      case "right":
        if (this.game.move(1)) this.onAction?.(action);
        break;
      case "softDrop":
        this.game.softDrop();
        break;
      case "hardDrop":
        this.game.hardDrop();
        break;
      case "rotateCounterclockwise":
        if (this.game.rotate(-1)) this.onAction?.(action);
        break;
      case "rotateClockwise":
        if (this.game.rotate(1)) this.onAction?.(action);
        break;
      case "hold":
        this.game.hold();
        break;
      case "pause":
        if (this.game.state.phase === "playing") this.game.pause();
        else this.game.resume();
        break;
    }
  }

  private validateInterval(value: number, name: string): number {
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      (name === "ARR" && value === 0)
    ) {
      const range = name === "ARR" ? "positive" : "non-negative";
      throw new RangeError(`${name} must be a finite ${range} number`);
    }
    return value;
  }
}
