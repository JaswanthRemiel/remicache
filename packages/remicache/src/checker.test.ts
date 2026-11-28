import { describe, expect, it } from 'vitest';
import { createChecker } from './checker.js';
import type { RequestShape } from './types.js';

const req = (content: string, extra: Partial<RequestShape> = {}): RequestShape => ({
  messages: [{ role: 'user', content }],
  params: { temperature: 0 },
  ...extra,
});

describe('checker pipeline', () => {
  it('reuses when nothing differs that matters, and passes similarity through', async () => {
    const d = await createChecker().check({
      incoming: req('What is the capital of France?'),
      cached: req('what is the capital of france'),
      similarity: 0.97,
    });
    expect(d).toMatchObject({ verdict: 'reuse', stage: 'guards', reasons: [], similarity: 0.97 });
    expect(d.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('stops at the first rejecting stage, with a reason code', async () => {
    const d = await createChecker().check({
      incoming: req('5 apples', { model: 'b' }),
      cached: req('50 apples', { model: 'a' }),
    });
    expect(d).toMatchObject({ verdict: 'reject', stage: 'context' });
    expect(d.reasons).toEqual([{ code: 'MODEL_MISMATCH', detail: 'b vs a' }]);
  });

  it('policy runs before context', async () => {
    const d = await createChecker().check({
      incoming: req('hi', { params: { temperature: 0.7 }, model: 'b' }),
      cached: req('hi', { model: 'a' }),
    });
    expect(d).toMatchObject({ verdict: 'reject', stage: 'policy' });
    expect(d.reasons[0]?.code).toBe('TEMPERATURE_NONZERO');
  });

  it('turning a guard off skips it; turning the context guard off skips it', async () => {
    const input = { incoming: req('5 apples'), cached: req('50 apples') };
    expect((await createChecker().check(input)).reasons[0]?.code).toBe('NUMBER_MISMATCH');
    expect((await createChecker({ guards: { numbers: false } }).check(input)).verdict).toBe(
      'reuse',
    );
    const ctx = { incoming: req('hi', { model: 'b' }), cached: req('hi', { model: 'a' }) };
    expect((await createChecker({ context: false }).check(ctx)).verdict).toBe('reuse');
  });

  it('fails closed on errors', async () => {
    const bad = { messages: null, params: { temperature: 0 } } as unknown as RequestShape;
    const d = await createChecker().check({ incoming: bad, cached: req('hi') });
    expect(d).toMatchObject({ verdict: 'reject', stage: 'error' });
    expect(d.reasons[0]?.code).toBe('INTERNAL_ERROR');
  });

  it('fails closed when over the latency budget', async () => {
    const d = await createChecker({ latencyBudgetMs: -1 }).check({
      incoming: req('hello there'),
      cached: req('hello there'),
    });
    expect(d).toMatchObject({ verdict: 'reject', stage: 'error' });
    expect(d.reasons[0]?.code).toBe('LATENCY_BUDGET');
  });

  it('typo tolerance can be turned off', async () => {
    const input = {
      incoming: req('is calangute beach crowded'),
      cached: req('is calangte beach crowded'),
    };
    expect((await createChecker().check(input)).verdict).toBe('reuse');
    expect((await createChecker({ typoTolerance: false }).check(input)).verdict).toBe('reject');
  });
});
