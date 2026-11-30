import type { PairOutcome } from './runner.js';
import { mulberry32 } from './rng.js';

export interface Rate {
  k: number;
  n: number;
  rate: number | null;
  /** 95% percentile bootstrap interval; null when n = 0. */
  ci: [number, number] | null;
}

export interface GroupMetrics {
  n: number;
  true_hit_rate: Rate; // right answers from cache among reuse pairs
  false_hit_rate: Rate; // wrong answers from cache among reject pairs
}

export interface Metrics extends GroupMetrics {
  errors: number;
  /** Crowded-cache mode only: B answered from a cached entry other than its own A (any label). */
  wrong_entry_hit_rate?: Rate;
  /** Crowded-cache mode only: B requests answered from cache (any entry), so no upstream call. */
  upstream_calls_avoided?: Rate;
  precision: Rate; // right answers among all hits
  by_category: Record<string, GroupMetrics>;
  by_origin: Record<string, GroupMetrics>;
  latency_ms: {
    a: { p50: number; p95: number; p99: number };
    b: { p50: number; p95: number; p99: number };
  };
  bootstrap: { iterations: number; seed: number };
}

export const BOOTSTRAP = { iterations: 2000, seed: 20261125 } as const;

/** Linear-interpolated percentile (type 7) of unsorted values. */
export function percentile(values: number[], q: number): number {
  if (values.length === 0) return Number.NaN;
  const s = [...values].sort((x, y) => x - y);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const frac = pos - lo;
  const a = s[lo] ?? Number.NaN;
  const b = s[Math.min(lo + 1, s.length - 1)] ?? a;
  return a + (b - a) * frac;
}

/** Rate of `pred` over `items`, with a percentile bootstrap CI (items resampled with replacement). */
export function bootstrapRate<T>(
  items: T[],
  pred: (x: T) => boolean,
  seed: number,
  iterations: number,
): Rate {
  const n = items.length;
  const k = items.filter(pred).length;
  if (n === 0) return { k, n, rate: null, ci: null };
  const flags = items.map(pred);
  const rng = mulberry32(seed);
  const stats: number[] = [];
  for (let i = 0; i < iterations; i++) {
    let c = 0;
    for (let j = 0; j < n; j++) if (flags[Math.floor(rng() * n)]) c++;
    stats.push(c / n);
  }
  return { k, n, rate: k / n, ci: [percentile(stats, 0.025), percentile(stats, 0.975)] };
}

/**
 * A right answer from cache: for a reuse pair, its own A's answer or an equivalent entry's; for a
 * reject pair, only an equivalent entry's (crowded-cache mode). In isolated mode every reuse hit
 * is right and every reject hit is wrong.
 */
const rightHit = (o: PairOutcome) =>
  o.hit && (o.hit_entry === 'equivalent' || (o.label === 'reuse' && o.hit_entry !== 'other'));

function groupMetrics(items: PairOutcome[], seed: number, iterations: number): GroupMetrics {
  return {
    n: items.length,
    true_hit_rate: bootstrapRate(
      items.filter((o) => o.label === 'reuse'),
      rightHit,
      seed,
      iterations,
    ),
    false_hit_rate: bootstrapRate(
      items.filter((o) => o.label === 'reject'),
      (o) => o.hit && !rightHit(o),
      seed + 1,
      iterations,
    ),
  };
}

function groupBy(
  items: PairOutcome[],
  key: (o: PairOutcome) => string,
  seed: number,
  iterations: number,
) {
  const keys = [...new Set(items.map(key))].sort();
  return Object.fromEntries(
    keys.map((k, i) => [
      k,
      groupMetrics(
        items.filter((o) => key(o) === k),
        seed + 10 * (i + 1),
        iterations,
      ),
    ]),
  );
}

/**
 * Latency percentiles per timed repeat, then the median across repeats, so a burst of machine
 * noise in one pass doesn't move the tail.
 */
export function latencyStats(
  outcomes: PairOutcome[],
  f: (o: PairOutcome) => number[],
): { p50: number; p95: number; p99: number } {
  const repeats = Math.max(0, ...outcomes.map((o) => f(o).length));
  const per = (q: number) =>
    percentile(
      Array.from({ length: repeats }, (_, r) =>
        percentile(
          outcomes.flatMap((o) => f(o)[r] ?? []),
          q,
        ),
      ),
      0.5,
    );
  return { p50: per(0.5), p95: per(0.95), p99: per(0.99) };
}

export function computeMetrics(
  outcomes: PairOutcome[],
  opts: { iterations: number; seed: number } = BOOTSTRAP,
): Metrics {
  const ok = outcomes.filter((o) => o.error === undefined);
  const { iterations, seed } = opts;
  const lat = (f: (o: PairOutcome) => number[]) => latencyStats(ok, f);
  return {
    ...groupMetrics(ok, seed, iterations),
    errors: outcomes.length - ok.length,
    precision: bootstrapRate(
      ok.filter((o) => o.hit),
      rightHit,
      seed + 2,
      iterations,
    ),
    ...(ok.some((o) => o.hit_entry_repeats)
      ? {
          wrong_entry_hit_rate: bootstrapRate(
            ok,
            (o) => o.hit_entry === 'other',
            seed + 3,
            iterations,
          ),
          upstream_calls_avoided: bootstrapRate(ok, (o) => o.hit, seed + 4, iterations),
        }
      : {}),
    by_category: groupBy(ok, (o) => o.category, seed + 1000, iterations),
    by_origin: groupBy(ok, (o) => o.origin, seed + 2000, iterations),
    latency_ms: { a: lat((o) => o.latency_samples_ms.a), b: lat((o) => o.latency_samples_ms.b) },
    bootstrap: { iterations, seed },
  };
}
