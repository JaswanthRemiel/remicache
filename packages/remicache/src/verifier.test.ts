import { describe, expect, it, vi } from 'vitest';
import { createChecker } from './checker.js';
import type { RequestShape, Verifier } from './types.js';

const req = (content: string): RequestShape => ({
  messages: [{ role: 'user', content }],
  params: { temperature: 0 },
});
/** Says "different" (score 0.1) when the texts differ only by the given word swap. */
function fakeVerifier(
  score: (a: string, b: string) => number = (a, b) => (a === b ? 0.99 : 0.1),
): Verifier & {
  calls: number;
} {
  const v = {
    name: 'fake',
    calls: 0,
    thresholds: { strict: 0.8, balanced: 0.5, lenient: 0.3 },
    score: (a: string, b: string) => {
      v.calls++;
      return Promise.resolve(score(a, b));
    },
  };
  return v;
}
// A swap the guards don't catch (debit/credit is an opposite pair, so it never reaches the verifier).
const swap = {
  incoming: req('which foods are safe for cats'),
  cached: req('which foods are safe for dogs'),
};

describe('verifier stage', () => {
  it('turns a guard-passed reuse into a reject, with the score in the decision', async () => {
    const v = fakeVerifier();
    const d = await createChecker({ verifier: v }).check({ ...swap, similarity: 0.97 });
    expect(d).toMatchObject({
      verdict: 'reject',
      stage: 'verifier',
      verifier: { name: 'fake', score: 0.1 },
    });
    expect(d.reasons[0]?.code).toBe('VERIFIER_DIFFERENT');
  });

  it('never overrules a guard: a guard rejection never reaches the verifier', async () => {
    const v = fakeVerifier(() => 1);
    const d = await createChecker({ verifier: v }).check({
      incoming: req('5 apples'),
      cached: req('50 apples'),
      similarity: 0.99,
    });
    expect(d).toMatchObject({ verdict: 'reject', stage: 'guards' });
    expect(v.calls).toBe(0);
  });

  it('gray mode: high band reuses without the verifier, low band rejects, the middle asks', async () => {
    const v = fakeVerifier();
    const c = createChecker({ verifier: v, verifierMode: 'gray', bands: { low: 0.8, high: 0.95 } });
    expect((await c.check({ ...swap, similarity: 0.97 })).stage).toBe('similarity');
    expect((await c.check({ ...swap, similarity: 0.97 })).verdict).toBe('reuse');
    const low = await c.check({ ...swap, similarity: 0.7 });
    expect(low).toMatchObject({ verdict: 'reject', stage: 'similarity' });
    expect(low.reasons[0]?.code).toBe('BELOW_LOW_BAND');
    expect(v.calls).toBe(0);
    expect((await c.check({ ...swap, similarity: 0.9 })).stage).toBe('verifier');
    expect(v.calls).toBe(1);
  });

  it('all mode: the verifier runs even above the high band; the low band still rejects', async () => {
    const v = fakeVerifier();
    const c = createChecker({ verifier: v, verifierMode: 'all', bands: { low: 0.8, high: 0.95 } });
    expect((await c.check({ ...swap, similarity: 0.99 })).verdict).toBe('reject');
    expect(v.calls).toBe(1);
    expect((await c.check({ ...swap, similarity: 0.5 })).stage).toBe('similarity');
  });

  it('without a similarity, gray mode asks the verifier', async () => {
    const v = fakeVerifier();
    await createChecker({ verifier: v, verifierMode: 'gray', bands: { high: 0.9 } }).check(swap);
    expect(v.calls).toBe(1);
  });

  it('uses the preset threshold, and an explicit threshold overrides it', async () => {
    const v = fakeVerifier(() => 0.6);
    const input = { incoming: req('hello there'), cached: req('hello there'), similarity: 0.9 };
    expect((await createChecker({ verifier: v, preset: 'balanced' }).check(input)).verdict).toBe(
      'reuse',
    );
    expect((await createChecker({ verifier: v, preset: 'strict' }).check(input)).verdict).toBe(
      'reject',
    );
    expect(
      (await createChecker({ verifier: v, preset: 'strict', verifierThreshold: 0.5 }).check(input))
        .verdict,
    ).toBe('reuse');
  });

  it('fails closed when the verifier throws or is too slow', async () => {
    const throwing: Verifier = {
      name: 'x',
      thresholds: { strict: 0.5, balanced: 0.5, lenient: 0.5 },
      score: () => Promise.reject(new Error('boom')),
    };
    const d = await createChecker({ verifier: throwing }).check(swap);
    expect(d).toMatchObject({ verdict: 'reject', stage: 'error' });
    vi.useFakeTimers();
    const slow: Verifier = {
      ...throwing,
      score: () =>
        new Promise((r) =>
          setTimeout(() => {
            r(1);
          }, 10_000),
        ),
    };
    const pending = createChecker({ verifier: slow, latencyBudgetMs: 20 }).check(swap);
    await vi.advanceTimersByTimeAsync(100);
    expect((await pending).reasons[0]?.code).toBe('LATENCY_BUDGET');
    vi.useRealTimers();
  });

  it('warns when a preset is used without a verifier', async () => {
    const d = await createChecker({ preset: 'strict' }).check(swap);
    expect(d.warnings?.[0]).toMatch(/NO_VERIFIER/);
    expect(d.verdict).toBe('reuse'); // guards only
  });
});
