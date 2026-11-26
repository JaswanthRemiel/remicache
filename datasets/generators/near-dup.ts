// Near-duplicate checks for freeform pairs, by MiniLM similarity of their texts.
import { cosine, createTransformersEmbedder, DEFAULT_EMBEDDING_MODEL } from 'remicache-bench';
import type { Pair, RequestShape } from 'remicache-bench';
import { join } from 'node:path';
import { DATASETS_DIR } from './inputs.js';

type Side = Pick<Pair, 'seed_id' | 'origin' | 'a' | 'b'>;
export type Vectors = Map<string, Float32Array>;

export const NEAR_DUP = {
  model: DEFAULT_EMBEDDING_MODEL,
  threshold: 0.9,
  // Similarities this close to the threshold could flip between platforms (float noise), so the
  // build refuses them and validate treats them as matches.
  margin: 0.001,
} as const;

/** All message contents, system prompt excluded, so context pairs compare whole conversations. */
export const pairText = (r: RequestShape): string => r.messages.map((m) => m.content).join('\n');

export async function embedTexts(texts: string[]): Promise<Vectors> {
  const emb = await createTransformersEmbedder({
    model: NEAR_DUP.model.model,
    revision: NEAR_DUP.model.revision,
    cacheDir: join(DATASETS_DIR, '..', '.cache', 'models'),
  });
  const unique = [...new Set(texts)].sort();
  const vecs = await emb.embed(unique);
  return new Map(unique.map((t, i) => [t, vecs[i] ?? new Float32Array()]));
}

const sim = (v: Vectors, x: RequestShape, y: RequestShape) =>
  cosine(v.get(pairText(x)) ?? new Float32Array(), v.get(pairText(y)) ?? new Float32Array());

/** Both sides must match, in either orientation. */
export function pairSimilarity(v: Vectors, x: Side, y: Side): number {
  return Math.max(
    Math.min(sim(v, x.a, y.a), sim(v, x.b, y.b)),
    Math.min(sim(v, x.a, y.b), sim(v, x.b, y.a)),
  );
}

/**
 * A freeform pair whose pair-level similarity to an earlier pair is >= the threshold takes that
 * pair's split. "Earlier" = any templated pair, or a freeform pair before it in input order
 * (Claude Code drafts, then claude.ai drafts, then handwritten), so adding pairs never moves
 * existing ones. Returns the overrides by seed_id.
 */
export function inheritSplits(
  drafts: Side[],
  splits: Map<string, 'dev' | 'test'>,
  v: Vectors,
): Map<string, { split: 'dev' | 'test'; from: string; similarity: number }> {
  const out = new Map<string, { split: 'dev' | 'test'; from: string; similarity: number }>();
  const anchors = drafts.filter((d) => d.origin !== 'freeform');
  for (const d of drafts.filter((x) => x.origin === 'freeform')) {
    let best = { s: 0, from: '' };
    for (const o of anchors) {
      if (o.seed_id === d.seed_id) continue;
      const s = pairSimilarity(v, d, o);
      if (s > best.s) best = { s, from: o.seed_id };
    }
    if (Math.abs(best.s - NEAR_DUP.threshold) < NEAR_DUP.margin)
      throw new Error(
        `${d.seed_id}: pair similarity ${best.s.toFixed(4)} to ${best.from} is too close to ` +
          `${String(NEAR_DUP.threshold)} to be platform-stable; edit or drop the pair`,
      );
    if (best.s >= NEAR_DUP.threshold) {
      const split = out.get(best.from)?.split ?? splits.get(best.from);
      if (split) out.set(d.seed_id, { split, from: best.from, similarity: best.s });
    }
    anchors.push(d);
  }
  return out;
}

/**
 * Errors: freeform pairs with a pair-level match in the other split. Warnings: freeform pairs
 * without a pair-level match where one side matches a text of another pair.
 */
export function nearDuplicateReport(
  pairs: (Side & { split: 'dev' | 'test' })[],
  v: Vectors,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cut = NEAR_DUP.threshold - NEAR_DUP.margin;
  for (const p of pairs.filter((x) => x.origin === 'freeform')) {
    const others = pairs.filter((o) => o.seed_id !== p.seed_id);
    let pairMatch = false;
    for (const o of others) {
      const s = pairSimilarity(v, p, o);
      if (s < cut) continue;
      pairMatch = true;
      if (o.split !== p.split)
        errors.push(
          `${p.seed_id} (${p.split}) near-duplicates ${o.seed_id} (${o.split}): pair similarity ${s.toFixed(3)}`,
        );
    }
    if (pairMatch) continue;
    let best = { s: 0, side: '', o: '' };
    for (const o of others)
      for (const [side, x] of [
        ['A', p.a],
        ['B', p.b],
      ] as const)
        for (const y of [o.a, o.b]) {
          const s = sim(v, x, y);
          if (s > best.s) best = { s, side, o: `${o.seed_id} (${o.split})` };
        }
    if (best.s >= cut)
      warnings.push(
        `${p.seed_id} (${p.split}) side ${best.side} matches ${best.o}: similarity ${best.s.toFixed(3)}`,
      );
  }
  return { errors, warnings };
}
