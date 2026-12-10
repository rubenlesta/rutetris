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

export const INPUT_ACTIONS: readonly InputAction[] = [
  "left",
  "right",
  "softDrop",
  "hardDrop",
  "rotateCounterclockwise",
  "rotateClockwise",
  "hold",
  "pause",
];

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

const RESERVED_KEY_CODES = new Set([
  "Tab",
  "Backspace",
  "AltLeft",
  "AltRight",
  "ControlLeft",
  "ControlRight",
  "MetaLeft",
  "MetaRight",
  "BrowserBack",
  "BrowserForward",
  "BrowserRefresh",
  "BrowserHome",
]);

export function isReservedKeyCode(code: string): boolean {
  return (
    RESERVED_KEY_CODES.has(code) ||
    /^F(?:[1-9]|1[0-2])$/.test(code) ||
    code.startsWith("Browser")
  );
}

export function findBindingConflicts(
  bindings: KeyBindings,
  code: string,
  except?: InputAction,
): InputAction[] {
  return INPUT_ACTIONS.filter(
    (action) => action !== except && bindings[action].includes(code),
  );
}

export type BindKeyResult =
  | { readonly ok: true; readonly bindings: KeyBindings }
  | {
      readonly ok: false;
      readonly reason: "reserved" | "conflict";
      readonly conflicts: readonly InputAction[];
    };

export function tryBindKey(
  bindings: KeyBindings,
  action: InputAction,
  code: string,
): BindKeyResult {
  if (isReservedKeyCode(code)) {
    return { ok: false, reason: "reserved", conflicts: [] };
  }
  const conflicts = findBindingConflicts(bindings, code, action);
  if (conflicts.length > 0) {
    return { ok: false, reason: "conflict", conflicts };
  }
  return {
    ok: true,
    bindings: { ...bindings, [action]: [code] },
  };
}

export function swapKeyBinding(
  bindings: KeyBindings,
  action: InputAction,
  code: string,
): KeyBindings {
  const conflict = findBindingConflicts(bindings, code, action)[0];
  if (!conflict) {
    const result = tryBindKey(bindings, action, code);
    if (!result.ok) throw new RangeError("Cannot bind a reserved key");
    return result.bindings;
  }

  const previousCode = bindings[action][0];
  if (!previousCode) throw new Error(`Action ${action} has no key binding`);
  const next: Record<InputAction, readonly string[]> = { ...bindings };
  next[action] = [code];
  next[conflict] = bindings[conflict].map((binding) =>
    binding === code ? previousCode : binding,
  );
  return next;
}

export function isValidKeyBindings(value: unknown): value is KeyBindings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const bindings = value as Record<string, unknown>;
  const seen = new Set<string>();
  for (const action of INPUT_ACTIONS) {
    const codes = bindings[action];
    if (
      !Array.isArray(codes) ||
      codes.length === 0 ||
      !codes.every(
        (code): code is string =>
          typeof code === "string" &&
          code.length > 0 &&
          code.length <= 32 &&
          !isReservedKeyCode(code),
      )
    ) {
      return false;
    }
    for (const code of codes) {
      if (seen.has(code)) return false;
      seen.add(code);
    }
  }
  return true;
}
