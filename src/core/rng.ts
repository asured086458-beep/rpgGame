/**
 * Seeded random numbers for everything that decides a match. The generator lives in the match
 * state, so the same seed and the same inputs replay the same match; pure decoration (particles,
 * wobble) uses Math.random and never disturbs it.
 */
export interface RandomSource {
  rng: number;
}

export function createSeed(): number {
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

/** Next number in [0, 1), mulberry32. */
export function random(source: RandomSource): number {
  source.rng = (source.rng + 0x6d2b79f5) >>> 0;
  let t = source.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
}

export function randomItem<T>(source: RandomSource, items: readonly T[]): T {
  return items[Math.floor(random(source) * items.length)];
}

/** Fisher-Yates shuffle into a new array. */
export function shuffled<T>(source: RandomSource, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(source) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
