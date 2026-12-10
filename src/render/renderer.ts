import type { GameSnapshot } from "../core/game";
import type { PieceId } from "../core/pieces";
import type { Locale } from "../i18n";
import type { VisualEffect } from "./effects/model";

export interface RenderSettings {
  readonly backgroundColor: string;
  readonly gridColor: string;
  readonly pieceColors: Readonly<Record<PieceId, string>>;
  readonly locale: Locale;
}

export interface Renderer {
  render(
    state: GameSnapshot,
    settings: RenderSettings,
    effects?: readonly VisualEffect[],
  ): void;
  resize(): void;
  dispose(): void;
}

export const DEFAULT_RENDER_SETTINGS: RenderSettings = {
  backgroundColor: "#0b1118",
  gridColor: "#1d2a35",
  pieceColors: {
    I: "#55d7e8",
    O: "#f6ca52",
    T: "#bd8cff",
    S: "#65d88d",
    Z: "#ff7180",
    J: "#619bff",
    L: "#ff9d59",
  },
  locale: "es",
};
