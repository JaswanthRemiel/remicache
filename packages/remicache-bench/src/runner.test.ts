import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { computeMetrics } from './metrics.js';
import { type MockUpstream, startMockUpstream } from './mock-upstream.js';
import { runIsolated } from './runner.js';
import { createChecker } from 'remicache';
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

  it('with a remicache checker, a rejected candidate is a miss and the decision is recorded', async () => {
    const system = createReferenceCache({
      threshold: 0.7,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
      checker: { checker: createChecker(), name: 'reference+remicache', config: { disabled: [] } },
    });
    expect(system.label).toBe('reference+remicache-t0.70');
    const out = await runIsolated(system, pairs, { stream: false, repeats: 2 });
    expect(
      out.map((o) => [o.category, o.hit, o.checker?.verdict, o.checker?.reasons[0]?.split(':')[0]]),
    ).toEqual([
      ['paraphrase', true, 'reuse', undefined],
      ['number', false, 'reject', 'NUMBER_MISMATCH'], // a hit without the checker at 0.7
      ['params', false, 'reject', 'MODEL_MISMATCH'],
      ['entity', false, undefined, undefined], // below the threshold: the checker never ran
    ]);
    expect(out[0]?.checker?.latency_ms).toHaveLength(2);
  });

  it('repeats passes, keeps every latency sample, and discards warmup pairs', async () => {
    const system = createReferenceCache({
      threshold: 0.9,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
    });
    const before = mock.requests();
    const out = await runIsolated(system, pairs, { stream: false, warmup: 2, repeats: 3 });
    // 2 warmup pairs + 3 passes over 4 pairs; each pair sends A, and B only on a miss
    const missesPerPass = out.filter((o) => !o.hit).length;
    expect(mock.requests() - before).toBe(2 * 2 - 1 + 3 * (4 + missesPerPass));
    expect(out.every((o) => o.latency_samples_ms.b.length === 3 && o.error === undefined)).toBe(
      true,
    );
  });

  it('flags a hit decision that changes between repeats', async () => {
    // Fake system: serves B from cache on the first pass only.
    let pass = 0;
    let counter = 0;
    let last = '';
    const flaky: SystemUnderTest = {
      label: 'flaky',
      name: 'flaky',
      config: {},
      reset: () => {
        pass++;
        last = '';
        return Promise.resolve();
      },
      send: () => {
        if (last && pass === 1) return Promise.resolve({ content: last });
        last = `[resp:${(++counter).toString(16).padStart(16, '0')}] x`;
        return Promise.resolve({ content: last });
      },
    };
    const out = await runIsolated(flaky, pairs.slice(0, 1), { stream: false, repeats: 2 });
    expect(out[0]?.error).toBe('hit decision differed between repeats (hit | miss)');
    expect(out[0]?.hit_repeats).toEqual([true, false]);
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
