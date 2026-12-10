import type { PieceId } from "../core/pieces";

export type VisualStyle = "minimal" | "retro" | "neon";

export interface StylePreset {
  readonly backgroundColor: string;
  readonly gridColor: string;
  readonly accentColor: string;
  readonly fontFamily: string;
  readonly pieceColors: Readonly<Record<PieceId, string>>;
}

export const STYLE_PRESETS: Readonly<Record<VisualStyle, StylePreset>> = {
  minimal: {
    backgroundColor: "#0b1118",
    gridColor: "#1d2a35",
    accentColor: "#6de0d1",
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    pieceColors: {
      I: "#55d7e8",
      O: "#f6ca52",
      T: "#bd8cff",
      S: "#65d88d",
      Z: "#ff7180",
      J: "#619bff",
      L: "#ff9d59",
    },
  },
  retro: {
    backgroundColor: "#17111d",
    gridColor: "#3d3048",
    accentColor: "#f5cf62",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    pieceColors: {
      I: "#6edbff",
      O: "#ffe66d",
      T: "#e879f9",
      S: "#5ee28b",
      Z: "#ff6868",
      J: "#6d83ff",
      L: "#ffae57",
    },
  },
  neon: {
    backgroundColor: "#10091c",
    gridColor: "#39254f",
    accentColor: "#fa71ff",
    fontFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    pieceColors: {
      I: "#20f4ff",
      O: "#fff04a",
      T: "#ed55ff",
      S: "#55ff96",
      Z: "#ff4f79",
      J: "#6585ff",
      L: "#ff9c4a",
    },
  },
};

export function isVisualStyle(value: unknown): value is VisualStyle {
  return value === "minimal" || value === "retro" || value === "neon";
}
