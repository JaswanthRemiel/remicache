// Crowded-cache mode (M6): preload one cache with every unique A side of the split plus
// distractors, then send every B side. Many similar entries compete, so a B can also be answered
// from the wrong entry. Still adversarial pairs, not representative traffic.
import { readFileSync } from 'node:fs';
import { canonicalJson } from './dataset/canonical.js';
import type { Pair, RequestShape } from './dataset/schema.js';
import { responseId } from './mock-upstream.js';
import { mulberry32 } from './rng.js';
import type { PairOutcome } from './runner.js';
import type { CheckerDebug, SystemUnderTest } from './systems/types.js';

export type EntryKind = 'a' | 'hard' | 'in_domain' | 'easy';
export interface CacheEntry {
  kind: EntryKind;
  request: RequestShape;
}

export interface CrowdedComposition {
  size: number;
  counts: Record<EntryKind, number>;
  seed: number;
}

const finalUser = (r: RequestShape) => r.messages.findLast((m) => m.role === 'user')?.content ?? '';
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export function readDistractors(file: string): RequestShape[] {
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => (JSON.parse(l) as { request: RequestShape }).request);
}

/**
 * The cache contents: every unique A side, then all hard and in-domain distractors, then easy
 * ones up to `size`. A distractor never has the text of one of this split's pair sides.
 * Returned in a seeded preload order.
 */
export function composeCache(
  pairs: Pair[],
  d: { hard: RequestShape[]; inDomain: RequestShape[]; easy: RequestShape[] },
  size: number,
  seed: number,
): { entries: CacheEntry[]; composition: CrowdedComposition } {
  const taken = new Set(pairs.flatMap((p) => [norm(finalUser(p.a)), norm(finalUser(p.b))]));
  const aKeys = new Set<string>();
  const entries: CacheEntry[] = [];
  for (const p of pairs) {
    const k = canonicalJson(p.a);
    if (!aKeys.has(k)) entries.push({ kind: 'a', request: p.a });
    aKeys.add(k);
  }
  const add = (kind: EntryKind, list: RequestShape[], max: number) => {
    for (const r of list) {
      if (entries.length >= max) return;
      const n = norm(finalUser(r));
      if (taken.has(n)) continue;
      taken.add(n);
      entries.push({ kind, request: r });
    }
  };
  add('hard', d.hard, Infinity);
  add('in_domain', d.inDomain, Infinity);
  if (entries.length > size)
    throw new Error(
      `--cache-size ${String(size)} is below the A sides + hard + in-domain distractors (${String(entries.length)})`,
    );
  add('easy', d.easy, size);
  if (entries.length < size)
    throw new Error(
      `only ${String(entries.length)} entries available for --cache-size ${String(size)}`,
    );
  const counts = { a: 0, hard: 0, in_domain: 0, easy: 0 };
  for (const e of entries) counts[e.kind]++;
  return { entries: shuffled(entries, seed), composition: { size, counts, seed } };
}

export interface PreloadStats {
  seconds: number;
  /** Preload requests answered from an earlier entry (so they added no entry of their own). */
  absorbed: number;
  /** A sides among them: their pair's B can't reach "its own" entry. */
  absorbed_a: number;
}

type Hit = 'own' | 'equivalent' | 'other' | 'miss';
type Source = NonNullable<PairOutcome['hit_source']>;

/**
 * Per repeat: clear the cache, preload every entry (untimed settle after each, as the system
 * needs), then send each B in a seeded order. Each B is classified black-box by the response it
 * gets: its pair's own A response ('own'); another cached response whose request is B itself or a
 * labelled reuse pair for B ('equivalent': a right answer); any other cached response ('other':
 * a wrong answer whatever the label); or a fresh one ('miss'). B misses are cached as they happen.
 */
export async function runCrowded(
  system: SystemUnderTest,
  pairs: Pair[],
  entries: CacheEntry[],
  opts: {
    stream: boolean;
    repeats: number;
    seed: number;
    onProgress?: (msg: string) => void;
  },
): Promise<{ outcomes: PairOutcome[]; preload: PreloadStats[] }> {
  const settle = () =>
    system.settleMs ? new Promise((r) => setTimeout(r, system.settleMs)) : Promise.resolve();
  const order = shuffled(
    pairs.map((_, i) => i),
    opts.seed + 1,
  );
  // An entry whose answer is right for B: B's exact request, or a labelled reuse pair (A -> B).
  const reusable = new Set(
    pairs
      .filter((p) => p.label === 'reuse')
      .map((p) => `${canonicalJson(p.a)}\n${canonicalJson(p.b)}`),
  );
  const preload: PreloadStats[] = [];
  const res = pairs.map(() => ({
    hits: [] as Hit[],
    latA: [] as number[],
    latB: [] as number[],
    checker: [] as CheckerDebug[],
    source: undefined as Source | undefined,
  }));
  const errors = new Map<number, string>();
  for (let r = 0; r < opts.repeats; r++) {
    await system.reset();
    const t0 = performance.now();
    // Response id -> the request that produced it and where it came from (fresh answers only).
    const known = new Map<string, { key: string; source: Source }>();
    const ownId = new Map<string, { id: string; fresh: boolean; ms: number }>();
    let absorbed = 0;
    let absorbedA = 0;
    for (const [i, e] of entries.entries()) {
      const t = performance.now();
      const out = await system.send(e.request, { stream: opts.stream });
      const ms = performance.now() - t;
      const id = responseId(out.content);
      if (id === undefined) throw new Error('preload response without a [resp:] id');
      const fresh = !known.has(id);
      if (!fresh) {
        absorbed++;
        if (e.kind === 'a') absorbedA++;
      }
      if (fresh)
        known.set(id, { key: canonicalJson(e.request), source: { kind: e.kind, index: i } });
      if (e.kind === 'a') ownId.set(canonicalJson(e.request), { id, fresh, ms });
      await settle();
      if ((i + 1) % 250 === 0)
        opts.onProgress?.(`preload ${String(i + 1)}/${String(entries.length)}`);
    }
    preload.push({
      seconds: Math.round((performance.now() - t0) / 100) / 10,
      absorbed,
      absorbed_a: absorbedA,
    });
    for (const [n, i] of order.entries()) {
      const p = pairs[i] as Pair;
      const own = ownId.get(canonicalJson(p.a));
      try {
        if (!own) throw new Error('A side missing from the preload');
        const t = performance.now();
        const out = await system.send(p.b, { stream: opts.stream });
        const ms = performance.now() - t;
        const id = responseId(out.content);
        if (id === undefined) throw new Error('response without a [resp:] id');
        const served = known.get(id);
        const source = served?.key;
        const b = canonicalJson(p.b);
        const hit: Hit =
          own.fresh && id === own.id
            ? 'own'
            : source === undefined
              ? 'miss'
              : source === b || reusable.has(`${source}\n${b}`)
                ? 'equivalent'
                : 'other';
        if (served === undefined) known.set(id, { key: b, source: { kind: 'b', pair: p.id } });
        // shortcut: the source of the first repeat only; repeats already must agree on the class.
        if (r === 0 && served && (hit === 'equivalent' || hit === 'other') && res[i])
          res[i].source = served.source;
        res[i]?.hits.push(hit);
        res[i]?.latA.push(own.ms);
        res[i]?.latB.push(ms);
        if (out.debug?.checker) res[i]?.checker.push(out.debug.checker);
      } catch (err) {
        errors.set(i, err instanceof Error ? err.message : String(err));
      }
      await settle();
      if ((n + 1) % 100 === 0) opts.onProgress?.(`B ${String(n + 1)}/${String(pairs.length)}`);
    }
    opts.onProgress?.(`repeat ${String(r + 1)}/${String(opts.repeats)} done`);
  }
  const median = (v: number[]) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)] ?? 0;
  const outcomes = pairs.map((p, i): PairOutcome => {
    const x = res[i] ?? { hits: [], latA: [], latB: [], checker: [], source: undefined };
    const base = {
      id: p.id,
      label: p.label,
      category: p.category,
      domain: p.domain,
      origin: p.origin,
      latency_a_ms: median(x.latA),
      latency_b_ms: median(x.latB),
      latency_samples_ms: { a: x.latA, b: x.latB },
      hit_repeats: x.hits.map((h) => h !== 'miss'),
      hit_entry_repeats: x.hits,
    };
    const error =
      errors.get(i) ??
      (new Set(x.hits).size > 1
        ? `hit decision differed between repeats (${x.hits.join(' | ')})`
        : x.hits.length === 0
          ? 'no runs'
          : undefined);
    if (error !== undefined) return { ...base, hit: false, error };
    const h = x.hits[0] as Hit;
    const c = x.checker[0];
    return {
      ...base,
      hit: h !== 'miss',
      ...(h !== 'miss' ? { hit_entry: h } : {}),
      ...(x.source ? { hit_source: x.source } : {}),
      ...(c
        ? {
            checker: {
              verdict: c.verdict,
              stage: c.stage,
              reasons: c.reasons,
              latency_ms: x.checker.map((k) => k.latencyMs),
            },
          }
        : {}),
    };
  });
  return { outcomes, preload };
}
