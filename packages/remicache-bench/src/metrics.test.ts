import { describe, expect, it } from 'vitest';
import { bootstrapRate, percentile } from './metrics.js';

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
