import type { Pair } from './dataset/schema.js';
import { responseId } from './mock-upstream.js';
import type { SystemUnderTest } from './systems/types.js';

export interface PairOutcome {
  id: string;
  label: Pair['label'];
  category: Pair['category'];
  domain: Pair['domain'];
  origin: Pair['origin'];
  /** B was answered with A's response (black-box: same [resp:] id). */
  hit: boolean;
  similarity?: number;
  latency_a_ms: number;
  latency_b_ms: number;
  error?: string;
}

/**
 * Isolated mode: for each pair, clear the cache, send A (cached), send B, and call it a hit if
 * B's response carries A's response id.
 */
export async function runIsolated(
  system: SystemUnderTest,
  pairs: Pair[],
  opts: { stream: boolean; onProgress?: (done: number) => void },
): Promise<PairOutcome[]> {
  const seen = new Set<string>();
  const out: PairOutcome[] = [];
  for (const p of pairs) {
    const base = {
      id: p.id,
      label: p.label,
      category: p.category,
      domain: p.domain,
      origin: p.origin,
    };
    let latA = 0;
    let latB = 0;
    try {
      await system.reset();
      let t = performance.now();
      const ra = await system.send(p.a, opts);
      latA = performance.now() - t;
      t = performance.now();
      const rb = await system.send(p.b, opts);
      latB = performance.now() - t;
      const idA = responseId(ra.content);
      const idB = responseId(rb.content);
      if (idA === undefined || idB === undefined) throw new Error('response without a [resp:] id');
      // A must be fresh: the cache was just cleared.
      if (seen.has(idA)) throw new Error('A was answered from an earlier pair; cache not cleared');
      seen.add(idA);
      seen.add(idB);
      const sim = rb.debug?.similarity;
      out.push({
        ...base,
        hit: idB === idA,
        ...(sim !== undefined ? { similarity: sim } : {}),
        latency_a_ms: latA,
        latency_b_ms: latB,
      });
    } catch (err) {
      out.push({
        ...base,
        hit: false,
        latency_a_ms: latA,
        latency_b_ms: latB,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    opts.onProgress?.(out.length);
  }
  return out;
}
