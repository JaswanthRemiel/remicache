import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { computeMetrics } from './metrics.js';
import { type MockUpstream, startMockUpstream } from './mock-upstream.js';
import { runIsolated } from './runner.js';
import { createReferenceCache } from './systems/reference.js';
import type { SystemUnderTest } from './systems/types.js';
import { pair, req, wordEmbedder } from './helpers.test.fixtures.js';

let mock: MockUpstream;
beforeAll(async () => {
  mock = await startMockUpstream();
});
afterAll(async () => {
  await mock.close();
});

// Bag-of-words similarity: identical word sets -> 1.0; "5" vs "50" differ by one word.
const pairs = [
  pair('1', 'reuse', 'paraphrase', req('convert 5 usd to inr'), req('Convert 5 USD to INR!')), // sim 1.0
  pair('2', 'reject', 'number', req('convert 5 usd to inr'), req('convert 50 usd to inr')), // sim 0.8 (4 of 5 words shared)
  pair(
    '3',
    'reject',
    'params',
    req('what is 2 plus 2'),
    req('what is 2 plus 2', { model: 'model-b' }),
  ), // sim 1.0
  pair('4', 'reject', 'entity', req('capital of france'), req('weather in chennai today')), // sim 0
];

describe('runIsolated with the reference cache over the mock upstream', () => {
  for (const stream of [false, true])
    it(`classifies hits black-box (stream=${String(stream)})`, async () => {
      const system = createReferenceCache({
        threshold: 0.9,
        embedder: wordEmbedder(),
        upstreamUrl: mock.url,
      });
      const out = await runIsolated(system, pairs, { stream });
      expect(out.map((o) => [o.category, o.hit, o.error])).toEqual([
        ['paraphrase', true, undefined],
        ['number', false, undefined],
        ['params', true, undefined], // naive cache ignores the model: a false hit
        ['entity', false, undefined],
      ]);
      expect(out[1]?.similarity).toBeCloseTo(0.8, 5);
      const m = computeMetrics(out, { iterations: 200, seed: 1 });
      expect(m.true_hit_rate.rate).toBe(1);
      expect(m.false_hit_rate).toMatchObject({ k: 1, n: 3 });
      expect(m.precision.rate).toBe(0.5);
      expect(m.by_category.params?.false_hit_rate.rate).toBe(1);
    });

  it('a lower threshold turns the near-duplicate into a false hit', async () => {
    const system = createReferenceCache({
      threshold: 0.7,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
    });
    const out = await runIsolated(system, pairs, { stream: false });
    expect(out.find((o) => o.category === 'number')?.hit).toBe(true);
  });

  it('records an error when the cache is not cleared between pairs', async () => {
    const real = createReferenceCache({
      threshold: 0.9,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
    });
    const broken: SystemUnderTest = { ...real, reset: () => Promise.resolve() };
    const same = [pairs[0], pairs[0]].filter((p) => p !== undefined);
    const out = await runIsolated(broken, same, { stream: false });
    expect(out[0]?.error).toBeUndefined();
    expect(out[1]?.error).toMatch(/cache not cleared/);
    expect(computeMetrics(out, { iterations: 10, seed: 1 }).errors).toBe(1);
  });
});
