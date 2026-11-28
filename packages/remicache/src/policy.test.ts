import { describe, expect, it } from 'vitest';
import { policyGate } from './policy.js';
import type { CheckInput } from './types.js';

const input = (params?: Record<string, unknown>, meta?: CheckInput['meta']): CheckInput => ({
  incoming: { messages: [{ role: 'user', content: 'x' }], ...(params ? { params } : {}) },
  cached: { messages: [{ role: 'user', content: 'x' }] },
  ...(meta ? { meta } : {}),
});
const code = (i: CheckInput, o = {}) => policyGate(i, o)?.code;

describe('policy gate', () => {
  it('temperature 0 passes; > 0 and missing are rejected by default', () => {
    expect(code(input({ temperature: 0 }))).toBeUndefined();
    expect(code(input({ temperature: 0.2 }))).toBe('TEMPERATURE_NONZERO');
    expect(code(input())).toBe('TEMPERATURE_MISSING');
    expect(code(input({ top_p: 1 }))).toBe('TEMPERATURE_MISSING');
    expect(code(input({ temperature: '0' }))).toBe('TEMPERATURE_INVALID');
  });
  it('options opt out', () => {
    expect(code(input({ temperature: 0.2 }), { allowNonZeroTemperature: true })).toBeUndefined();
    expect(code(input(), { allowMissingTemperature: true })).toBeUndefined();
  });
  it('tool-call responses and never-cache routes are rejected', () => {
    const t = { temperature: 0 };
    expect(code(input(t, { cachedResponseHadToolCalls: true }))).toBe('TOOL_CALLS');
    expect(
      code(input(t, { cachedResponseHadToolCalls: true }), { allowToolCalls: true }),
    ).toBeUndefined();
    expect(code(input(t, { route: '/pay' }), { neverCacheRoutes: ['/pay'] })).toBe(
      'NEVER_CACHE_ROUTE',
    );
    expect(code(input(t, { route: '/faq' }), { neverCacheRoutes: ['/pay'] })).toBeUndefined();
  });
});
