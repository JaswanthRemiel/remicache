import { describe, expect, it } from 'vitest';
import { falseHitAtTrueHit, percentile, rocAuc } from './verifier-eval.js';

describe('verifier evaluation', () => {
  it('ROC AUC: perfect, reversed, ties and empty groups', () => {
    expect(rocAuc([0.9, 0.8], [0.1, 0.2])).toBe(1);
    expect(rocAuc([0.1], [0.9])).toBe(0);
    expect(rocAuc([0.5], [0.5])).toBe(0.5);
    expect(rocAuc([], [0.5])).toBeNull();
  });
  it('false hits at a true-hit level use the highest threshold that keeps that share', () => {
    const pos = [0.9, 0.8, 0.7, 0.6]; // keep 75% -> threshold 0.7
    const neg = [0.95, 0.65, 0.1];
    expect(falseHitAtTrueHit(pos, neg, 0.75)).toEqual({ threshold: 0.7, fh: 1 / 3 });
    expect(falseHitAtTrueHit(pos, neg, 1)?.threshold).toBe(0.6);
  });
  it('percentile (nearest rank)', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3, 4], 99)).toBe(4);
  });
});
