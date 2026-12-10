import { PIECE_IDS, type PieceId } from "../core/pieces";
import {
  DEFAULT_KEY_BINDINGS,
  isValidKeyBindings,
  type KeyBindings,
} from "../input/bindings";
import { STYLE_PRESETS, isVisualStyle, type VisualStyle } from "./styles";

export type DisplayMode = "2d" | "3d";
export type CameraPreset = "front" | "top" | "tilted";
export type EffectIntensity = "off" | "reduced" | "full";
export type PieceColors = Readonly<Record<PieceId, string>>;

export interface Settings {
  readonly mode: DisplayMode;
  readonly camera: CameraPreset;
  readonly style: VisualStyle;
  readonly pieceColors: PieceColors;
  readonly backgroundColor: string;
  readonly locale: "es" | "en";
  readonly effectIntensity: EffectIntensity;
  readonly sound: {
    readonly muted: boolean;
    readonly volume: number;
  };
  readonly dasMs: number;
  readonly arrMs: number;
  readonly keyBindings: KeyBindings;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SETTINGS_STORAGE_KEY = "rutetris:settings:v1";
export const SETTINGS_VERSION = 1;
const DAS_RANGE = { min: 80, max: 300 };
const ARR_RANGE = { min: 10, max: 100 };
const COLOR_PATTERN = /^#[\da-f]{6}$/i;

export function createDefaultSettings(
  locale: "es" | "en" = "es",
  prefersReducedMotion = false,
): Settings {
  const preset = STYLE_PRESETS.minimal;
  return {
    mode: "2d",
    camera: "front",
    style: "minimal",
    pieceColors: { ...preset.pieceColors },
    backgroundColor: preset.backgroundColor,
    locale,
    effectIntensity: prefersReducedMotion ? "reduced" : "full",
    sound: { muted: false, volume: 0.6 },
    dasMs: 150,
    arrMs: 40,
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

export function detectLocale(language: string | undefined): "es" | "en" {
  return language?.toLowerCase().startsWith("es") ? "es" : "en";
}

export function settingsForStyle(
  settings: Settings,
  style: VisualStyle,
): Settings {
  const preset = STYLE_PRESETS[style];
  return {
    ...settings,
    style,
    pieceColors: { ...preset.pieceColors },
    backgroundColor: preset.backgroundColor,
  };
}

export function resetStyleColors(settings: Settings): Settings {
  const preset = STYLE_PRESETS[settings.style];
  return {
    ...settings,
    pieceColors: { ...preset.pieceColors },
    backgroundColor: preset.backgroundColor,
  };
}

export function parseSettings(
  serialized: string | null,
  defaults: Settings = createDefaultSettings(),
): Settings {
  if (serialized === null) return defaults;

  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return defaults;
  }
  if (!isRecord(value) || value.version !== SETTINGS_VERSION) return defaults;
  const source = value.settings;
  if (!isRecord(source)) return defaults;

  const style = isVisualStyle(source.style) ? source.style : defaults.style;
  const palette = STYLE_PRESETS[style];
  const storedColors = isRecord(source.pieceColors) ? source.pieceColors : {};
  const pieceColors = Object.fromEntries(
    PIECE_IDS.map((id) => [
      id,
      isColor(storedColors[id]) ? storedColors[id] : palette.pieceColors[id],
    ]),
  ) as Record<PieceId, string>;
  const storedSound = isRecord(source.sound) ? source.sound : {};

  return {
    mode:
      source.mode === "2d" || source.mode === "3d"
        ? source.mode
        : defaults.mode,
    camera: isCameraPreset(source.camera) ? source.camera : defaults.camera,
    style,
    pieceColors,
    backgroundColor: isColor(source.backgroundColor)
      ? source.backgroundColor
      : palette.backgroundColor,
    locale:
      source.locale === "en" || source.locale === "es"
        ? source.locale
        : defaults.locale,
    effectIntensity: isEffectIntensity(source.effectIntensity)
      ? source.effectIntensity
      : defaults.effectIntensity,
    sound: {
      muted:
        typeof storedSound.muted === "boolean"
          ? storedSound.muted
          : defaults.sound.muted,
      volume: isInRange(storedSound.volume, 0, 1)
        ? storedSound.volume
        : defaults.sound.volume,
    },
    dasMs: isIntegerInRange(source.dasMs, DAS_RANGE.min, DAS_RANGE.max)
      ? source.dasMs
      : defaults.dasMs,
    arrMs: isIntegerInRange(source.arrMs, ARR_RANGE.min, ARR_RANGE.max)
      ? source.arrMs
      : defaults.arrMs,
    keyBindings: isValidKeyBindings(source.keyBindings)
      ? source.keyBindings
      : defaults.keyBindings,
  };
}

export function createBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export class SettingsStore {
  private storage: StorageLike | null;
  private loaded = false;
  private current: Settings;

  constructor(
    storage: StorageLike | null = createBrowserStorage(),
    private readonly defaults: Settings = createDefaultSettings(),
  ) {
    this.storage = storage;
    this.current = defaults;
  }

  get settings(): Settings {
    return this.load();
  }

  load(): Settings {
    if (this.loaded) return this.current;
    this.loaded = true;
    if (!this.storage) return this.current;

    let serialized: string | null;
    try {
      serialized = this.storage.getItem(SETTINGS_STORAGE_KEY);
    } catch {
      this.storage = null;
      this.current = this.defaults;
      return this.current;
    }
    this.current = parseSettings(serialized, this.defaults);
    return this.current;
  }

  save(settings: Settings): Settings {
    this.current = settings;
    this.loaded = true;
    if (this.storage) {
      try {
        this.storage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify({ version: SETTINGS_VERSION, settings }),
        );
      } catch {
        this.storage = null;
      }
    }
    return this.current;
  }
}

export const HIGH_SCORE_STORAGE_KEY = "rutetris:high-score:v1";
const HIGH_SCORE_VERSION = 1;

export class HighScoreStore {
  private storage: StorageLike | null;
  private loaded = false;
  private current = 0;

  constructor(storage: StorageLike | null = createBrowserStorage()) {
    this.storage = storage;
  }

  get score(): number {
    return this.load();
  }

  load(): number {
    if (this.loaded) return this.current;
    this.loaded = true;
    if (!this.storage) return this.current;

    let serialized: string | null;
    try {
      serialized = this.storage.getItem(HIGH_SCORE_STORAGE_KEY);
    } catch {
      this.storage = null;
      return this.current;
    }
    if (serialized === null) return this.current;

    let value: unknown;
    try {
      value = JSON.parse(serialized);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return this.current;
    }
    if (
      isRecord(value) &&
      value.version === HIGH_SCORE_VERSION &&
      Number.isSafeInteger(value.score) &&
      typeof value.score === "number" &&
      value.score >= 0
    ) {
      this.current = value.score;
    }
    return this.current;
  }

  update(score: number): number {
    if (!Number.isSafeInteger(score) || score < 0) {
      throw new RangeError("high score must be a non-negative safe integer");
    }
    if (score <= this.score) return this.current;
    this.current = score;
    if (this.storage) {
      try {
        this.storage.setItem(
          HIGH_SCORE_STORAGE_KEY,
          JSON.stringify({ version: HIGH_SCORE_VERSION, score }),
        );
      } catch {
        this.storage = null;
      }
    }
    return this.current;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && COLOR_PATTERN.test(value);
}

function isEffectIntensity(value: unknown): value is EffectIntensity {
  return value === "off" || value === "reduced" || value === "full";
}

function isCameraPreset(value: unknown): value is CameraPreset {
  return value === "front" || value === "top" || value === "tilted";
}

function isInRange(
  value: unknown,
  minimum: number,
  maximum: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function isIntegerInRange(
  value: unknown,
  minimum: number,
  maximum: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}
