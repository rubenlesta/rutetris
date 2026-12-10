import { describe, expect, it } from "vitest";
import {
  createDefaultSettings,
  parseSettings,
  SettingsStore,
  detectLocale,
  type StorageLike,
} from "./model";

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("settings persistence", () => {
  it("uses browser-derived locale and reduced-motion defaults", () => {
    expect(detectLocale("es-MX")).toBe("es");
    expect(detectLocale("fr-FR")).toBe("en");
    expect(createDefaultSettings("es", true)).toMatchObject({
      locale: "es",
      effectIntensity: "reduced",
    });
    expect(createDefaultSettings("en").locale).toBe("en");
  });

  it("falls back to defaults for corrupt JSON and unknown versions", () => {
    const defaults = createDefaultSettings("en", true);
    expect(parseSettings("{broken", defaults)).toEqual(defaults);
    expect(
      parseSettings(JSON.stringify({ version: 2, settings: {} }), defaults),
    ).toEqual(defaults);
  });

  it("replaces an invalid field without discarding valid neighboring settings", () => {
    const defaults = createDefaultSettings();
    const settings = parseSettings(
      JSON.stringify({
        version: 1,
        settings: {
          locale: "en",
          dasMs: 210,
          sound: { muted: true, volume: 4 },
          pieceColors: { I: "#123456", O: "invalid" },
        },
      }),
      defaults,
    );

    expect(settings.locale).toBe("en");
    expect(settings.dasMs).toBe(210);
    expect(settings.sound).toEqual({
      muted: true,
      volume: defaults.sound.volume,
    });
    expect(settings.pieceColors.I).toBe("#123456");
    expect(settings.pieceColors.O).toBe(defaults.pieceColors.O);
  });

  it("defaults a missing or invalid camera without discarding other settings", () => {
    const defaults = createDefaultSettings("en");
    const previousVersion = parseSettings(
      JSON.stringify({
        version: 1,
        settings: { style: "neon", locale: "es" },
      }),
      defaults,
    );
    const invalidCamera = parseSettings(
      JSON.stringify({
        version: 1,
        settings: { ...defaults, camera: "orbit", style: "retro" },
      }),
      defaults,
    );

    expect(previousVersion).toMatchObject({
      camera: "front",
      style: "neon",
      locale: "es",
    });
    expect(invalidCamera).toMatchObject({ camera: "front", style: "retro" });
  });

  it("round-trips the selected camera preset and 3D display mode", () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    store.save({ ...store.settings, mode: "3d", camera: "top" });

    expect(new SettingsStore(storage).load()).toMatchObject({
      mode: "3d",
      camera: "top",
    });
  });

  it("round-trips saved settings", () => {
    const storage = new MemoryStorage();
    const first = new SettingsStore(storage);
    const settings = {
      ...first.settings,
      style: "retro" as const,
      pieceColors: { ...first.settings.pieceColors, I: "#123456" },
      backgroundColor: "#222222",
      locale: "en" as const,
      sound: { muted: true, volume: 0.25 },
    };
    first.save(settings);

    expect(new SettingsStore(storage).settings).toEqual(settings);
  });

  it("continues in memory when storage access is unavailable", () => {
    const unavailable: StorageLike = {
      getItem: () => {
        throw new Error("storage denied");
      },
      setItem: () => {
        throw new Error("storage denied");
      },
    };
    const store = new SettingsStore(unavailable);
    expect(store.settings.locale).toBe("es");
    const updated = { ...store.settings, locale: "en" as const };
    expect(store.save(updated).locale).toBe("en");
    expect(store.settings.locale).toBe("en");
  });
});
