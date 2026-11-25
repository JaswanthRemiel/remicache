import { describe, expect, it } from 'vitest';
import { bootstrapRate, computeMetrics, percentile } from './metrics.js';
import type { PairOutcome } from './runner.js';

describe('percentile', () => {
  it('interpolates linearly', () => {
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([10], 0.99)).toBe(10);
    expect(percentile([3, 1, 2], 0)).toBe(1);
    expect(Number.isNaN(percentile([], 0.5))).toBe(true);
  });
});

describe('bootstrapRate', () => {
  const items = Array.from({ length: 100 }, (_, i) => i < 30);
  it('is deterministic and brackets the point estimate', () => {
    const a = bootstrapRate(items, (x) => x, 7, 1000);
    expect(a).toEqual(bootstrapRate(items, (x) => x, 7, 1000));
    expect(a.rate).toBe(0.3);
    const [lo, hi] = a.ci ?? [0, 0];
    expect(lo).toBeLessThan(0.3);
    expect(hi).toBeGreaterThan(0.3);
    // Normal approximation: 0.3 ± 1.96*sqrt(0.21/100) ≈ [0.21, 0.39]
    expect(lo).toBeGreaterThan(0.18);
    expect(hi).toBeLessThan(0.42);
  });
  it('handles empty and degenerate groups', () => {
    expect(bootstrapRate([], () => true, 1, 10)).toEqual({ k: 0, n: 0, rate: null, ci: null });
    expect(bootstrapRate([true, true], (x) => x, 1, 10).ci).toEqual([1, 1]);
  });
});

describe('latency percentiles', () => {
  it('take the median across repeats, so one noisy repeat does not move p99', () => {
    const outcomes: PairOutcome[] = Array.from({ length: 100 }, (_, i) => ({
      id: String(i),
      label: 'reuse',
      category: 'number',
      domain: 'general',
      origin: 'template',
      hit: true,
      latency_a_ms: 1,
      latency_b_ms: 1,
      // repeat 1 has a burst of slow samples; repeats 0 and 2 are steady
      latency_samples_ms: { a: [1, 1, 1], b: [1 + i / 100, i < 20 ? 50 : 1, 1 + i / 100] },
    }));
    const m = computeMetrics(outcomes, { iterations: 10, seed: 1 });
    expect(m.latency_ms.b.p99).toBeLessThan(2);
    expect(m.latency_ms.b.p50).toBeCloseTo(1.495, 3);
  });
});
