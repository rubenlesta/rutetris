import type { Game } from "../core/game";

export type InputAction =
  | "left"
  | "right"
  | "softDrop"
  | "hardDrop"
  | "rotateCounterclockwise"
  | "rotateClockwise"
  | "hold"
  | "pause";

export type KeyBindings = Readonly<Record<InputAction, readonly string[]>>;

export interface KeyboardSettings {
  readonly dasMs: number;
  readonly arrMs: number;
  readonly bindings: KeyBindings;
}

interface RepeatState {
  elapsedMs: number;
  nextRepeatMs: number;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  softDrop: ["ArrowDown"],
  hardDrop: ["Space"],
  rotateCounterclockwise: ["KeyZ"],
  rotateClockwise: ["KeyX", "ArrowUp"],
  hold: ["KeyC", "ShiftLeft", "ShiftRight"],
  pause: ["KeyP", "Escape"],
};

const REPEATABLE_ACTIONS: ReadonlySet<InputAction> = new Set([
  "left",
  "right",
  "softDrop",
]);

export class KeyboardInput {
  private readonly pressed = new Set<string>();
  private readonly repeatStates = new Map<string, RepeatState>();
  private readonly bindings: KeyBindings;
  private readonly target: Window | null;
  private readonly dasMs: number;
  private readonly arrMs: number;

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
        this.game.move(-1);
        break;
      case "right":
        this.game.move(1);
        break;
      case "softDrop":
        this.game.softDrop();
        break;
      case "hardDrop":
        this.game.hardDrop();
        break;
      case "rotateCounterclockwise":
        this.game.rotate(-1);
        break;
      case "rotateClockwise":
        this.game.rotate(1);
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
