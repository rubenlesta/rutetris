import "./styles.css";
import { Game } from "./core/game";
import { KeyboardInput } from "./input/keyboard";
import { Canvas2DRenderer } from "./render/canvas2d";
import { DEFAULT_RENDER_SETTINGS } from "./render/renderer";
import { GameUI } from "./ui/hud";

const canvas = document.querySelector<HTMLCanvasElement>("#game-board");
if (!canvas) throw new Error("Missing game board canvas");

const game = new Game();
const renderer = new Canvas2DRenderer(canvas);
const input = new KeyboardInput(game);
const ui = new GameUI(document);

ui.startButton.addEventListener("click", () => game.start());
ui.resumeButton.addEventListener("click", () => game.resume());

const FIXED_STEP_MS = 1000 / 60;
const MAX_FRAME_MS = 250;
let accumulatorMs = 0;
let lastFrameMs: number | null = null;
let highScore = 0;
let animationFrameId = 0;

const resize = (): void => renderer.resize();
window.addEventListener("resize", resize);
resize();

function frame(timestampMs: number): void {
  if (lastFrameMs !== null) {
    accumulatorMs += Math.min(timestampMs - lastFrameMs, MAX_FRAME_MS);
  }
  lastFrameMs = timestampMs;

  while (accumulatorMs >= FIXED_STEP_MS) {
    input.update(FIXED_STEP_MS);
    game.tick(FIXED_STEP_MS);
    accumulatorMs -= FIXED_STEP_MS;
  }

  const state = game.state;
  highScore = Math.max(highScore, state.score);
  renderer.render(state, DEFAULT_RENDER_SETTINGS);
  ui.update(state, highScore);
  animationFrameId = window.requestAnimationFrame(frame);
}

function dispose(): void {
  window.cancelAnimationFrame(animationFrameId);
  window.removeEventListener("resize", resize);
  input.dispose();
  renderer.dispose();
}

window.addEventListener("pagehide", dispose, { once: true });
animationFrameId = window.requestAnimationFrame(frame);
