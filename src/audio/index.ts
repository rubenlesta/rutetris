import type { VisualStyle } from "../settings/styles";

type SoundKind = "move" | "rotate" | "lock" | "line" | "gameOver";

interface SoundPack {
  readonly wave: OscillatorType;
  readonly pitch: number;
  readonly attackSeconds: number;
  readonly releaseSeconds: number;
}

const SOUND_PACKS: Readonly<Record<VisualStyle, SoundPack>> = {
  minimal: {
    wave: "sine",
    pitch: 1,
    attackSeconds: 0.012,
    releaseSeconds: 0.12,
  },
  retro: {
    wave: "square",
    pitch: 0.78,
    attackSeconds: 0.004,
    releaseSeconds: 0.075,
  },
  neon: {
    wave: "sawtooth",
    pitch: 1.24,
    attackSeconds: 0.025,
    releaseSeconds: 0.2,
  },
};

const MAX_ACTIVE_VOICES = 8;

export class AudioManager {
  private context: AudioContext | null = null;
  private readonly voices: OscillatorNode[] = [];
  private muted = false;
  private volume = 0.6;
  private style: VisualStyle = "minimal";

  constructor(
    private readonly createContext: () => AudioContext = () =>
      new AudioContext(),
  ) {}

  configure(settings: {
    readonly muted: boolean;
    readonly volume: number;
    readonly style: VisualStyle;
  }): void {
    this.muted = settings.muted;
    this.volume = settings.volume;
    this.style = settings.style;
  }

  resumeFromGesture(): void {
    if (!this.context) {
      try {
        this.context = this.createContext();
      } catch {
        return;
      }
    }
    if (this.context.state === "suspended") {
      void this.context.resume().catch(() => {
        this.context = null;
      });
    }
  }

  playMove(rotated = false): void {
    this.play(rotated ? "rotate" : "move");
  }

  playLock(): void {
    this.play("lock");
  }

  playLines(count: 1 | 2 | 3 | 4): void {
    const notes: Readonly<Record<1 | 2 | 3 | 4, readonly number[]>> = {
      1: [523],
      2: [523, 659],
      3: [392, 494, 659],
      4: [392, 523, 659, 784],
    };
    notes[count].forEach((frequency, index) => {
      this.playTone(frequency, 0.16, 0.23, index * 0.055);
    });
  }

  playGameOver(): void {
    [392, 311, 233].forEach((frequency, index) => {
      this.playTone(frequency, 0.28, 0.28, index * 0.13);
    });
  }

  dispose(): void {
    for (const voice of this.voices.splice(0)) {
      try {
        voice.stop();
      } catch {
        // A voice may already have ended.
      }
    }
    const context = this.context;
    this.context = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined);
    }
  }

  private play(kind: Exclude<SoundKind, "line" | "gameOver">): void {
    const frequency = kind === "move" ? 280 : kind === "rotate" ? 420 : 185;
    const duration = kind === "lock" ? 0.12 : 0.075;
    this.playTone(frequency, duration, 0.2);
  }

  private playTone(
    baseFrequency: number,
    durationSeconds: number,
    gain: number,
    delaySeconds = 0,
  ): void {
    if (this.muted || this.volume <= 0) return;
    if (!this.context || this.context.state !== "running") return;

    const context = this.context;
    const pack = SOUND_PACKS[this.style];
    if (this.voices.length >= MAX_ACTIVE_VOICES) {
      const oldest = this.voices.shift();
      if (oldest) {
        try {
          oldest.stop();
        } catch {
          // A voice may already have ended.
        }
      }
    }

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const start = context.currentTime + delaySeconds;
    const end = start + durationSeconds;
    oscillator.type = pack.wave;
    oscillator.frequency.setValueAtTime(baseFrequency * pack.pitch, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(
      Math.max(0.0001, gain * this.volume),
      start + pack.attackSeconds,
    );
    const releaseStart = Math.max(
      start + pack.attackSeconds,
      end - Math.min(pack.releaseSeconds, durationSeconds * 0.75),
    );
    envelope.gain.setValueAtTime(
      Math.max(0.0001, gain * this.volume),
      releaseStart,
    );
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope);
    envelope.connect(context.destination);
    oscillator.onended = () => {
      const index = this.voices.indexOf(oscillator);
      if (index >= 0) this.voices.splice(index, 1);
      oscillator.disconnect();
      envelope.disconnect();
    };
    this.voices.push(oscillator);
    oscillator.start(start);
    oscillator.stop(end);
  }
}
