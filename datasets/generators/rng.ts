import { createHash } from 'node:crypto';
import { mulberry32 } from 'remicache-bench';

export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

/** Build-wide seed. Changing it reshuffles splits and A/B orientation. */
export const BUILD_SEED = 'remicache-v0.1';

/** Deterministic PRNG keyed by a string, so adding one seed doesn't reshuffle others. */
export function rngFor(key: string): () => number {
  return mulberry32(parseInt(sha256(`${BUILD_SEED}:${key}`).slice(0, 8), 16));
}

/** Fisher-Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}
