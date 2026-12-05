import type { Pair } from './dataset/schema.js';
import { responseId } from './mock-upstream.js';
import type { CheckerDebug, SystemUnderTest } from './systems/types.js';

export interface PairOutcome {
  id: string;
  label: Pair['label'];
  category: Pair['category'];
  domain: Pair['domain'];
  origin: Pair['origin'];
  /** B was answered with A's response (black-box: same [resp:] id). */
  hit: boolean;
  similarity?: number;
  /** The remicache decision on B's cache candidate, if a checker ran (latency: one per repeat). */
  checker?: { verdict: 'reuse' | 'reject'; stage: string; reasons: string[]; latency_ms: number[] };
  /** Median over repeats. */
  latency_a_ms: number;
  latency_b_ms: number;
  /** Every timed sample (one per repeat); latency percentiles are computed over these. */
  latency_samples_ms: { a: number[]; b: number[] };
  /** The hit decision of every repeat that ran, in order (a disagreement is also an error). */
  hit_repeats?: boolean[];
  /**
   * Crowded-cache mode: which entry answered B. 'own' = its pair's A; 'equivalent' = another
   * entry whose request is B itself or a labelled reuse pair for B (a right answer); 'other' = any
   * other cached entry (another A, a distractor or an earlier B): a wrong answer whatever the label.
   */
  hit_entry?: 'own' | 'equivalent' | 'other';
  hit_entry_repeats?: ('own' | 'equivalent' | 'other' | 'miss')[];
  /** Crowded-cache mode, first repeat: the entry that served an 'equivalent' or 'other' hit. */
  hit_source?:
    { kind: 'a' | 'hard' | 'in_domain' | 'easy'; index: number } | { kind: 'b'; pair: string };
  error?: string;
}

interface PairRun {
  idA: string;
  idB: string;
  sim: number | undefined;
  checker: CheckerDebug | undefined;
  latA: number;
  latB: number;
}

async function runPair(system: SystemUnderTest, p: Pair, stream: boolean): Promise<PairRun> {
  await system.reset();
  let t = performance.now();
  const ra = await system.send(p.a, { stream });
  const latA = performance.now() - t;
  if (system.settleMs) await new Promise((r) => setTimeout(r, system.settleMs));
  t = performance.now();
  const rb = await system.send(p.b, { stream });
  const latB = performance.now() - t;
  const idA = responseId(ra.content);
  const idB = responseId(rb.content);
  if (idA === undefined || idB === undefined) throw new Error('response without a [resp:] id');
  return { idA, idB, sim: rb.debug?.similarity, checker: rb.debug?.checker, latA, latB };
}

const median = (v: number[]) => {
  const s = [...v].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
};

/**
 * Isolated mode: for each pair, clear the cache, send A (cached), send B, and call it a hit if
 * B's response carries A's response id. `warmup` pairs are run first and discarded; the whole
 * pass is then repeated `repeats` times for stable latency percentiles, and hit decisions must
 * agree across repeats.
 */
export async function runIsolated(
  system: SystemUnderTest,
  pairs: Pair[],
  opts: { stream: boolean; warmup?: number; repeats?: number; onProgress?: (done: number) => void },
): Promise<PairOutcome[]> {
  const repeats = Math.max(1, opts.repeats ?? 1);
  for (const p of pairs.slice(0, opts.warmup ?? 0))
    await runPair(system, p, opts.stream).catch(() => undefined);
  const seen = new Set<string>();
  const runs: (PairRun | Error)[][] = pairs.map(() => []);
  for (let r = 0; r < repeats; r++)
    for (const [i, p] of pairs.entries()) {
      let res: PairRun | Error;
      try {
        res = await runPair(system, p, opts.stream);
        // A must be fresh: the cache was just cleared.
        if (seen.has(res.idA))
          throw new Error('A was answered from an earlier pair; cache not cleared');
        seen.add(res.idA);
        seen.add(res.idB);
      } catch (err) {
        res = err instanceof Error ? err : new Error(String(err));
      }
      runs[i]?.push(res);
      opts.onProgress?.(r * pairs.length + i + 1);
    }

  return pairs.map((p, i) => {
    const base = {
      id: p.id,
      label: p.label,
      category: p.category,
      domain: p.domain,
      origin: p.origin,
    };
    const rs = runs[i] ?? [];
    const ok = rs.filter((x): x is PairRun => !(x instanceof Error));
    const failed = rs.find((x): x is Error => x instanceof Error);
    const samples = { a: ok.map((x) => x.latA), b: ok.map((x) => x.latB) };
    const lat = {
      latency_a_ms: median(samples.a),
      latency_b_ms: median(samples.b),
      latency_samples_ms: samples,
    };
    const hitRepeats = ok.map((x) => x.idA === x.idB);
    const hits = new Set(hitRepeats);
    // When repeats disagree, keep each repeat's checker decision so the cause is visible.
    const perRepeat = ok
      .map((x) =>
        x.checker
          ? `${x.checker.verdict}:${x.checker.stage}${x.checker.reasons[0] ? `:${x.checker.reasons[0]}` : ''}`
          : x.idA === x.idB
            ? 'hit'
            : 'miss',
      )
      .join(' | ');
    const error =
      failed?.message ??
      (hits.size > 1 ? `hit decision differed between repeats (${perRepeat})` : undefined);
    if (error !== undefined || !ok[0])
      return { ...base, hit: false, ...lat, hit_repeats: hitRepeats, error: error ?? 'no runs' };
    const sim = ok[0].sim;
    const c = ok[0].checker;
    return {
      ...base,
      hit: ok[0].idA === ok[0].idB,
      hit_repeats: hitRepeats,
      ...(sim !== undefined ? { similarity: sim } : {}),
      ...(c
        ? {
            checker: {
              verdict: c.verdict,
              stage: c.stage,
              reasons: c.reasons,
              latency_ms: ok.flatMap((x) => (x.checker ? [x.checker.latencyMs] : [])),
            },
          }
        : {}),
      ...lat,
    };
  });
}
