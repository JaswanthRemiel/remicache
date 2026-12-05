import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createChecker } from 'remicache';
import { composeCache, runCrowded, type CacheEntry } from './crowded.js';
import { pair, req, wordEmbedder } from './helpers.test.fixtures.js';
import { computeMetrics } from './metrics.js';
import { type MockUpstream, startMockUpstream } from './mock-upstream.js';
import { createReferenceCache } from './systems/reference.js';

let mock: MockUpstream;
beforeAll(async () => {
  mock = await startMockUpstream();
});
afterAll(async () => {
  await mock.close();
});

const p1 = pair(
  '1',
  'reuse',
  'paraphrase',
  req('convert 5 usd to inr'),
  req('Convert 5 USD to INR!'),
);
const p2 = pair('2', 'reject', 'entity', req('capital of france'), req('capital of germany'));
const p3 = pair(
  '3',
  'reuse',
  'paraphrase',
  req('weather in chennai today'),
  req('rain forecast mumbai'),
);
const entry = (kind: CacheEntry['kind'], text: string): CacheEntry => ({
  kind,
  request: req(text),
});

describe('crowded-cache mode', () => {
  it('tells own hits, wrong-entry hits and misses apart, black-box', async () => {
    const system = createReferenceCache({
      threshold: 0.7,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
    });
    const entries = [
      entry('a', 'convert 5 usd to inr'),
      entry('a', 'capital of france'),
      entry('a', 'weather in chennai today'),
      entry('hard', 'capital of germany please'), // nearest to p2's B (cos 0.87): a wrong answer
    ];
    const { outcomes, preload } = await runCrowded(system, [p1, p2, p3], entries, {
      stream: false,
      repeats: 2,
      seed: 1,
    });
    expect(outcomes.map((o) => [o.hit, o.hit_entry, o.error])).toEqual([
      [true, 'own', undefined],
      [true, 'other', undefined],
      [false, undefined, undefined],
    ]);
    expect(outcomes[1]?.hit_source).toEqual({ kind: 'hard', index: 3 });
    expect(outcomes[0]?.hit_source).toBeUndefined();
    expect(preload.map((p) => [p.absorbed, p.absorbed_a])).toEqual([
      [0, 0],
      [0, 0],
    ]);
    const m = computeMetrics(outcomes, { iterations: 100, seed: 1 });
    expect(m.true_hit_rate).toMatchObject({ k: 1, n: 2 });
    expect(m.false_hit_rate).toMatchObject({ k: 1, n: 1 });
    expect(m.wrong_entry_hit_rate).toMatchObject({ k: 1, n: 3 });
    expect(m.upstream_calls_avoided).toMatchObject({ k: 2, n: 3 });
  });

  it("B's exact request cached by another pair is an equivalent (right) hit, not a false hit", async () => {
    const system = createReferenceCache({
      threshold: 0.95,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
    });
    // q: reject pair whose B ("capital of france") is p2's A, so it is cached in its own right.
    const q = pair('5', 'reject', 'entity', req('capital of spain'), req('capital of france'));
    const { outcomes } = await runCrowded(
      system,
      [p2, q],
      [entry('a', 'capital of france'), entry('a', 'capital of spain')],
      { stream: false, repeats: 1, seed: 1 },
    );
    expect(outcomes[1]).toMatchObject({
      hit: true,
      hit_entry: 'equivalent',
      hit_source: { kind: 'a', index: 0 },
    });
    const m = computeMetrics(outcomes, { iterations: 10, seed: 1 });
    expect(m.false_hit_rate).toMatchObject({ k: 0, n: 2 });
    expect(m.precision).toMatchObject({ k: 1, n: 1 });
  });

  it('an A side answered from an earlier entry is absorbed: its B can only hit the wrong entry', async () => {
    const system = createReferenceCache({
      threshold: 0.7,
      embedder: wordEmbedder(),
      upstreamUrl: mock.url,
    });
    const entries = [entry('easy', 'convert 5 usd to inr!!'), entry('a', 'convert 5 usd to inr')];
    const { outcomes, preload } = await runCrowded(system, [p1], entries, {
      stream: false,
      repeats: 1,
      seed: 1,
    });
    expect(preload[0]).toMatchObject({ absorbed: 1, absorbed_a: 1 });
    expect(outcomes[0]).toMatchObject({ hit: true, hit_entry: 'other' });
    expect(computeMetrics(outcomes, { iterations: 10, seed: 1 }).true_hit_rate.k).toBe(0);
  });

  it('top-3: when the nearest entry is rejected, a further one can still be reused', async () => {
    const p = pair(
      '4',
      'reuse',
      'paraphrase',
      req('convert 5 usd into inr'),
      req('please convert 5 usd to inr'),
    );
    const entries = [
      entry('a', 'convert 5 usd into inr'),
      entry('hard', 'please convert 50 usd to inr'),
    ];
    const run = async (candidates: number) => {
      const system = createReferenceCache({
        threshold: 0.7,
        embedder: wordEmbedder(),
        upstreamUrl: mock.url,
        checker: { checker: createChecker(), name: 'reference+remicache', config: {} },
        candidates,
      });
      return (await runCrowded(system, [p], entries, { stream: false, repeats: 1, seed: 1 }))
        .outcomes[0];
    };
    expect(await run(1)).toMatchObject({
      hit: false,
      checker: { verdict: 'reject', stage: 'guards' },
    });
    expect(await run(3)).toMatchObject({ hit: true, hit_entry: 'own' });
  });

  it('composes every A side once, then hard and in-domain distractors, then easy ones up to the size', () => {
    const { entries, composition } = composeCache(
      [p1, p2, { ...p3, a: p1.a }],
      {
        hard: [req('capital of germany please'), req('Capital of  Germany')], // second equals p2's B
        inDomain: [req('how tall is everest')],
        easy: [req('tell me a joke'), req('name a fruit'), req('name a colour')],
      },
      6,
      7,
    );
    expect(composition.counts).toEqual({ a: 2, hard: 1, in_domain: 1, easy: 2 });
    expect(entries).toHaveLength(6);
    expect(() => composeCache([p1, p2], { hard: [], inDomain: [], easy: [] }, 1, 7)).toThrow(
      /below/,
    );
  });
});
