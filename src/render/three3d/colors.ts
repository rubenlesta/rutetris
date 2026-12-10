import type { PieceId } from "../../core/pieces";
import type { RenderSettings } from "../renderer";

export interface ThreeColorSettings {
  readonly background: number;
  readonly grid: number;
  readonly pieces: Readonly<Record<PieceId, number>>;
}

export function hexColorToThree(color: string): number {
  if (!/^#[\da-f]{6}$/i.test(color)) {
    throw new RangeError(`Invalid RGB hex color: ${color}`);
  }
  return Number.parseInt(color.slice(1), 16);
}

export function settingsColorsToThree(
  settings: RenderSettings,
): ThreeColorSettings {
  return {
    background: hexColorToThree(settings.backgroundColor),
    grid: hexColorToThree(settings.gridColor),
    pieces: {
      I: hexColorToThree(settings.pieceColors.I),
      O: hexColorToThree(settings.pieceColors.O),
      T: hexColorToThree(settings.pieceColors.T),
      S: hexColorToThree(settings.pieceColors.S),
      Z: hexColorToThree(settings.pieceColors.Z),
      J: hexColorToThree(settings.pieceColors.J),
      L: hexColorToThree(settings.pieceColors.L),
    },
  };
}
