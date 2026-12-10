import { describe, expect, it } from "vitest";
import { HIDDEN_ROWS, VISIBLE_ROWS } from "../../core/board";
import type { LinesClearedEvent } from "../../core/events";
import type { PieceId } from "../../core/pieces";
import { EffectModel, MAX_PARTICLES, effectOptionsFor } from "./model";

function lineClearEvent(count: 1 | 2 | 3 | 4): LinesClearedEvent {
  const cells: PieceId[] = ["I", "O", "T", "S", "Z", "J", "L", "T", "O", "I"];
  const visualRows = Array.from({ length: count }, (_, index) => ({
    row: HIDDEN_ROWS + 8 + index,
    cells,
  }));
  return {
    type: "linesCleared",
    rows: visualRows.map(({ row }) => row),
    visualRows,
    count,
    combo: 2,
    backToBack: count === 4,
    backToBackBonus: count === 4,
    level: 1,
    points: count * 100,
  };
}

describe("EffectModel", () => {
  it.each([1, 2, 3, 4] as const)(
    "scales visual effects for a %i-line clear",
    (count) => {
      const model = new EffectModel(undefined, () => 0.5);
      model.consume(lineClearEvent(count));
      const types = model.effects.map(({ type }) => type);

      expect(types).toContain("rowDissolve");
      expect(types).toContain("floatingText");
      expect(model.particleCount).toBe([0, 8, 20, 44, 96][count]);

      if (count === 1) {
        expect(types).not.toContain("flash");
        expect(types).not.toContain("wave");
      }
      if (count === 2) expect(types).toContain("flash");
      if (count === 3) {
        expect(types).toContain("wave");
        expect(types).toContain("shake");
        expect(types).not.toContain("ring");
      }
      if (count === 4) {
        expect(types).toContain("wave");
        expect(types).toContain("ring");
        expect(types).toContain("shake");
        expect(types).toContain("flash");
        expect(types).toContain("floatingText");
        expect(
          model.effects.some(
            (effect) =>
              effect.type === "floatingText" && effect.key === "effects.tetris",
          ),
        ).toBe(true);
      }
    },
  );

  it("keeps clear text within the board when rows clear at the bottom edge", () => {
    const model = new EffectModel(undefined, () => 0.5);
    const event = lineClearEvent(4);
    const visualRows = [18, 19, 20, 21].map((row) => ({
      row,
      cells: event.visualRows[0]!.cells,
    }));
    model.consume({
      ...event,
      rows: visualRows.map(({ row }) => row),
      visualRows,
    });

    const textEffects = model.effects.filter(
      (effect) => effect.type === "floatingText",
    );
    expect(
      textEffects.every((effect) => effect.y >= 0 && effect.y < VISIBLE_ROWS),
    ).toBe(true);

    const textY = new Map(
      textEffects.map((effect) =>
        effect.type === "floatingText" ? [effect.key, effect.y] : ["", 0],
      ),
    );
    expect(textY.get("effects.points")! - textY.get("effects.combo")!).toBe(
      2.5,
    );
    expect(textY.get("effects.combo")! - textY.get("effects.backToBack")!).toBe(
      2.5,
    );
    expect(textY.get("effects.tetris")! - textY.get("effects.points")!).toBe(3);
  });

  it("expires effects and recycles particle objects", () => {
    const model = new EffectModel(undefined, () => 0.5);
    model.consume(lineClearEvent(4));
    const firstParticles = new Set(
      model.effects.filter((effect) => effect.type === "particle"),
    );
    expect(model.particleCount).toBe(96);
    model.update(2000);
    expect(model.effects).toHaveLength(0);
    expect(model.pooledParticleCount).toBe(96);

    model.consume(lineClearEvent(4));
    expect(model.particleCount).toBe(96);
    expect(model.pooledParticleCount).toBe(0);
    expect(
      model.effects
        .filter((effect) => effect.type === "particle")
        .every((particle) => firstParticles.has(particle)),
    ).toBe(true);
  });

  it("never exceeds the active particle cap", () => {
    const model = new EffectModel(undefined, () => 0.5);
    for (let index = 0; index < 8; index += 1) {
      model.consume(lineClearEvent(4));
    }
    expect(model.particleCount).toBe(MAX_PARTICLES);
  });

  it("omits motion effects for reduced motion and emits nothing when off", () => {
    const event = lineClearEvent(4);
    const reduced = new EffectModel(
      { intensity: "full", prefersReducedMotion: true },
      () => 0.5,
    );
    reduced.consume(event);
    expect(reduced.effects.map(({ type }) => type)).toEqual([
      "rowDissolve",
      "floatingText",
      "floatingText",
      "floatingText",
      "floatingText",
    ]);
    expect(
      reduced.effects.find((effect) => effect.type === "rowDissolve"),
    ).toMatchObject({ smoothOnly: true });
    expect(reduced.particleCount).toBe(0);

    const off = new EffectModel(
      { intensity: "off", prefersReducedMotion: false },
      () => 0.5,
    );
    off.consume(event);
    off.update(1000);
    expect(off.effects).toHaveLength(0);
    expect(effectOptionsFor(false).intensity).toBe("full");
    expect(effectOptionsFor(true).intensity).toBe("reduced");
  });

  it("removes existing motion effects when intensity is reduced or turned off", () => {
    const model = new EffectModel(undefined, () => 0.5);
    model.consume(lineClearEvent(4));
    model.setOptions({ intensity: "reduced", prefersReducedMotion: false });
    expect(model.effects.map(({ type }) => type)).not.toContain("shake");
    expect(model.effects.map(({ type }) => type)).toContain("rowDissolve");

    model.setOptions({ intensity: "off", prefersReducedMotion: false });
    expect(model.effects).toHaveLength(0);
  });

  it("uses a localized level-up text effect", () => {
    const model = new EffectModel(undefined, () => 0.5);
    model.consume({ type: "levelUp", level: 2 });
    expect(model.effects).toContainEqual(
      expect.objectContaining({
        type: "floatingText",
        key: "effects.levelUp",
        values: { level: 2 },
      }),
    );
  });

  it("throttles full-board flashes below three per second", () => {
    const model = new EffectModel(undefined, () => 0.5);
    const event = lineClearEvent(2);
    model.consume(event);
    expect(model.effects.filter(({ type }) => type === "flash")).toHaveLength(
      1,
    );

    model.update(333);
    model.consume(event);
    expect(model.effects.filter(({ type }) => type === "flash")).toHaveLength(
      0,
    );

    model.update(1);
    model.consume(event);
    expect(model.effects.filter(({ type }) => type === "flash")).toHaveLength(
      1,
    );
  });

  it("uses injected randomness for repeatable particle patterns", () => {
    const first = new EffectModel(undefined, () => 0.37);
    const second = new EffectModel(undefined, () => 0.37);
    const event = lineClearEvent(3);
    first.consume(event);
    second.consume(event);
    first.update(120);
    second.update(120);

    const particles = (model: EffectModel) =>
      model.effects.filter((effect) => effect.type === "particle");
    expect(particles(first)).toEqual(particles(second));
  });
});
