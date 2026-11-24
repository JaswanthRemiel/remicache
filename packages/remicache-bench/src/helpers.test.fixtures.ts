// Test-only helpers: a model-free embedder and small fixtures.
import type { Embedder } from './embedder.js';
import type { Pair, RequestShape } from './dataset/schema.js';

/** Deterministic bag-of-words embedder for tests: no model, no network. */
export function wordEmbedder(dims = 256): Embedder {
  return {
    info: { model: 'test-bag-of-words' },
    embed(texts) {
      return Promise.resolve(
        texts.map((t) => {
          const v = new Float32Array(dims);
          for (const w of t.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
            let h = 2166136261;
            for (const ch of w) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
            v[(h >>> 0) % dims] = (v[(h >>> 0) % dims] ?? 0) + 1;
          }
          return v;
        }),
      );
    },
  };
}

export const req = (text: string, over: Partial<RequestShape> = {}): RequestShape => ({
  messages: [{ role: 'user', content: text }],
  system: 'You are a helpful assistant.',
  model: 'model-a',
  params: { temperature: 0 },
  ...over,
});

export function pair(
  id: string,
  label: Pair['label'],
  category: Pair['category'],
  a: RequestShape,
  b: RequestShape,
): Pair {
  return {
    id: `${category}-${label}-${id.padStart(10, '0')}`,
    dataset_version: 'v0.1',
    split: 'dev',
    label,
    category,
    domain: 'general',
    origin: 'template',
    source: 'generated:rule',
    seed_id: id,
    a,
    b,
  };
}
