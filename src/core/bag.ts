import { PIECE_IDS, type PieceId } from "./pieces";

export type RandomSource = () => number;

export class SevenBag {
  private remaining: PieceId[] = [];

  constructor(private readonly random: RandomSource = Math.random) {}

  next(): PieceId {
    if (this.remaining.length === 0) this.refill();
    return this.remaining.pop()!;
  }

  private refill(): void {
    const bag = [...PIECE_IDS];

    for (let index = bag.length - 1; index > 0; index -= 1) {
      const sample = this.random();
      if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
        throw new RangeError("RNG must return a finite value in [0, 1)");
      }
      const swapIndex = Math.floor(sample * (index + 1));
      [bag[index], bag[swapIndex]] = [bag[swapIndex]!, bag[index]!];
    }

    this.remaining = bag;
  }
}
