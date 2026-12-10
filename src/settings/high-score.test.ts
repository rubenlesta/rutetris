import { describe, expect, it } from "vitest";
import {
  HIGH_SCORE_STORAGE_KEY,
  HighScoreStore,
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

describe("HighScoreStore", () => {
  it("updates and persists only a higher score", () => {
    const storage = new MemoryStorage();
    const store = new HighScoreStore(storage);
    expect(store.update(100)).toBe(100);
    expect(store.update(80)).toBe(100);
    expect(new HighScoreStore(storage).score).toBe(100);
  });

  it("recovers from a corrupt stored score and can persist a later record", () => {
    const storage = new MemoryStorage();
    storage.setItem(HIGH_SCORE_STORAGE_KEY, "{broken");
    const store = new HighScoreStore(storage);
    expect(store.score).toBe(0);
    store.update(42);
    expect(new HighScoreStore(storage).score).toBe(42);
  });
});
