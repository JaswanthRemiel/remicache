// M5 verifier model comparison: score dev pairs with each candidate cross-encoder, then compare
// models on all pairs (threshold-free ROC AUC + false hits at fixed true-hit levels) and set
// per-preset thresholds on the pairs that pass the M4 guards.
import { cpus, platform, release, totalmem } from 'node:os';
import { cpuHasAvx512Vnni } from '@remicache/verifier';
import type { Pair } from './dataset/schema.js';
import { lastUserText } from './systems/reference.js';

export interface ScoredPair {
  id: string;
  label: Pair['label'];
  category: Pair['category'];
  origin: Pair['origin'];
  /** score(cached = A, incoming = B) and the reverse order. */
  ab: number;
  ba: number;
}

export interface VerifierScoresFile {
  schema: 'remicache-bench/verifier-scores@1';
  created_at: string;
  model: string;
  key: string;
  revision: string;
  file: string;
  /** CPU architecture the file targets (it may run on another one, e.g. the AVX2 file on ARM). */
  file_arch: string;
  /** ONNX Runtime intra-op threads; absent = the runtime default. */
  threads?: number;
  hardware: Record<string, string | number>;
  dataset: { version: string; split: string; file_sha256: string };
  /** Per-call latency (ms) after warmup, one order and both orders batched. */
  latency_ms: {
    one_order: { p50: number; p99: number; n: number };
    both_orders: { p50: number; p99: number; n: number };
  };
  load_ms: number;
  pairs: ScoredPair[];
}

export function hardware(): Record<string, string | number> {
  const c = cpus();
  return {
    cpu: c[0]?.model ?? 'unknown',
    logical_cores: c.length,
    memory_gb: Math.round(totalmem() / 2 ** 30),
    platform: `${platform()} ${release()}`,
    arch: process.arch,
    avx512_vnni: cpuHasAvx512Vnni() ? 'yes' : 'no',
    node: process.version,
  };
}

export function percentile(v: number[], p: number): number {
  if (v.length === 0) return Number.NaN;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] ?? Number.NaN;
}

/** ROC AUC: probability a random reuse pair scores above a random reject pair (ties count half). */
export function rocAuc(pos: number[], neg: number[]): number | null {
  if (pos.length === 0 || neg.length === 0) return null;
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

/**
 * False hit rate at the highest threshold that keeps at least `targetTh` of reuse pairs
 * (score ≥ threshold counts as "same", i.e. a hit).
 */
export function falseHitAtTrueHit(
  pos: number[],
  neg: number[],
  targetTh: number,
): { threshold: number; fh: number } | null {
  if (pos.length === 0 || neg.length === 0) return null;
  const sorted = [...pos].sort((a, b) => b - a);
  const k = Math.ceil(targetTh * pos.length);
  const threshold = sorted[k - 1];
  if (threshold === undefined) return null;
  return { threshold, fh: neg.filter((s) => s >= threshold).length / neg.length };
}

export interface ScorableVerifier {
  score(cached: string, incoming: string): Promise<number>;
}

/** Scores every pair in both orders and times single calls. */
export async function scorePairs(
  pairs: Pair[],
  oneOrder: ScorableVerifier,
  bothOrders: ScorableVerifier,
  warmup = 10,
): Promise<{ scored: ScoredPair[]; latency: VerifierScoresFile['latency_ms'] }> {
  const texts = pairs.map((p) => [lastUserText(p.a), lastUserText(p.b)] as const);
  for (const [a, b] of texts.slice(0, warmup)) {
    await oneOrder.score(a, b);
    await bothOrders.score(a, b);
  }
  const t1: number[] = [];
  const t2: number[] = [];
  const scored: ScoredPair[] = [];
  for (const [i, p] of pairs.entries()) {
    const [a, b] = texts[i] ?? ['', ''];
    let t = performance.now();
    const ab = await oneOrder.score(a, b);
    t1.push(performance.now() - t);
    const ba = await oneOrder.score(b, a);
    t = performance.now();
    await bothOrders.score(a, b);
    t2.push(performance.now() - t);
    scored.push({ id: p.id, label: p.label, category: p.category, origin: p.origin, ab, ba });
  }
  const stat = (v: number[]) => ({ p50: percentile(v, 50), p99: percentile(v, 99), n: v.length });
  return { scored, latency: { one_order: stat(t1), both_orders: stat(t2) } };
}
