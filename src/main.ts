import "./styles.css";
import { AudioManager } from "./audio";
import { Game } from "./core/game";
import { KeyboardInput } from "./input/keyboard";
import { Canvas2DRenderer } from "./render/canvas2d";
import { EffectModel } from "./render/effects";
import { GameUI } from "./ui/hud";
import {
  createBrowserStorage,
  createDefaultSettings,
  detectLocale,
  HighScoreStore,
  SettingsStore,
  type Settings,
} from "./settings/model";
import { SettingsPanel } from "./settings/panel";
import { STYLE_PRESETS } from "./settings/styles";

const canvas = document.querySelector<HTMLCanvasElement>("#game-board");
if (!canvas) throw new Error("Missing game board canvas");

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const browserLocale = detectLocale(navigator.language);
const storage = createBrowserStorage();
const settingsStore = new SettingsStore(
  storage,
  createDefaultSettings(browserLocale, motionPreference.matches),
);
const highScoreStore = new HighScoreStore(storage);
let settings = settingsStore.load();
let highScore = highScoreStore.load();

const game = new Game();
const renderer = new Canvas2DRenderer(canvas);
const audio = new AudioManager();
const effects = new EffectModel({
  intensity: settings.effectIntensity,
  prefersReducedMotion: motionPreference.matches,
});
audio.configure({
  muted: settings.sound.muted,
  volume: settings.sound.volume,
  style: settings.style,
});
const ui = new GameUI(document);
const input = new KeyboardInput(
  game,
  {
    dasMs: settings.dasMs,
    arrMs: settings.arrMs,
    bindings: settings.keyBindings,
  },
  window,
  (action) =>
    audio.playMove(
      action === "rotateCounterclockwise" || action === "rotateClockwise",
    ),
);
let settingsPanel: SettingsPanel | null = null;
let rendererSettings = createRendererSettings(settings);
let lastPhase = game.state.phase;
let accumulatorMs = 0;
let lastFrameMs: number | null = null;
let animationFrameId = 0;

function createRendererSettings(current: Settings) {
  const preset = STYLE_PRESETS[current.style];
  return {
    backgroundColor: current.backgroundColor,
    gridColor: preset.gridColor,
    pieceColors: current.pieceColors,
    locale: current.locale,
  } as const;
}

function applyTheme(current: Settings): void {
  const preset = STYLE_PRESETS[current.style];
  const root = document.documentElement.style;
  root.setProperty("--app-font", preset.fontFamily);
  root.setProperty("--accent", preset.accentColor);
  root.setProperty("--page-background", preset.backgroundColor);
  document
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute("content", preset.backgroundColor);
}

function applySettings(next: Settings): void {
  settings = settingsStore.save(next);
  input.updateSettings({
    dasMs: settings.dasMs,
    arrMs: settings.arrMs,
    bindings: settings.keyBindings,
  });
  effects.setOptions({
    intensity: settings.effectIntensity,
    prefersReducedMotion: motionPreference.matches,
  });
  audio.configure({
    muted: settings.sound.muted,
    volume: settings.sound.volume,
    style: settings.style,
  });
  rendererSettings = createRendererSettings(settings);
  applyTheme(settings);
  ui.applyTranslations(settings.locale);
  settingsPanel?.render(settings);
}

function openSettings(): void {
  if (game.state.phase === "playing") game.pause();
  input.setEnabled(false);
}

settingsPanel = new SettingsPanel(
  settings,
  applySettings,
  openSettings,
  () => input.setEnabled(true),
  document,
);

ui.startButton.addEventListener("click", () => game.start());
ui.resumeButton.addEventListener("click", () => game.resume());
applyTheme(settings);
ui.applyTranslations(settings.locale);

const FIXED_STEP_MS = 1000 / 60;
const MAX_FRAME_MS = 250;
const resize = (): void => renderer.resize();
const updateMotionPreference = (event: MediaQueryListEvent): void => {
  effects.setOptions({
    intensity: settings.effectIntensity,
    prefersReducedMotion: event.matches,
  });
};
const activateAudio = (): void => {
  audio.resumeFromGesture();
  document.removeEventListener("pointerdown", activateAudio);
  document.removeEventListener("keydown", activateAudio);
};

document.addEventListener("pointerdown", activateAudio);
document.addEventListener("keydown", activateAudio);
window.addEventListener("resize", resize);
motionPreference.addEventListener("change", updateMotionPreference);
resize();

function frame(timestampMs: number): void {
  if (lastFrameMs !== null) {
    accumulatorMs += Math.min(timestampMs - lastFrameMs, MAX_FRAME_MS);
  }
  lastFrameMs = timestampMs;

  while (accumulatorMs >= FIXED_STEP_MS) {
    input.update(FIXED_STEP_MS);
    game.tick(FIXED_STEP_MS);
    for (const event of game.consumeEvents()) {
      effects.consume(event);
      if (event.type === "pieceLocked") audio.playLock();
      if (event.type === "linesCleared") audio.playLines(event.count);
    }
    effects.update(FIXED_STEP_MS);
    accumulatorMs -= FIXED_STEP_MS;
  }

  const state = game.state;
  if (state.phase === "gameOver" && lastPhase !== "gameOver") {
    highScore = highScoreStore.update(state.score);
    audio.playGameOver();
  }
  lastPhase = state.phase;

  renderer.render(state, rendererSettings, effects.effects);
  ui.update(state, highScore, settings);
  animationFrameId = window.requestAnimationFrame(frame);
}

function dispose(): void {
  window.cancelAnimationFrame(animationFrameId);
  window.removeEventListener("resize", resize);
  motionPreference.removeEventListener("change", updateMotionPreference);
  document.removeEventListener("pointerdown", activateAudio);
  document.removeEventListener("keydown", activateAudio);
  input.dispose();
  audio.dispose();
  renderer.dispose();
}

window.addEventListener("pagehide", dispose, { once: true });
animationFrameId = window.requestAnimationFrame(frame);
