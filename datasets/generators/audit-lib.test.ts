import { describe, expect, it } from 'vitest';
import type { Pair } from 'remicache-bench';
import {
  computeAgreement,
  describeDiff,
  drawAuditSample,
  latestAnswers,
  renderReport,
  sampleForAudit,
  wilson,
} from './audit-lib.js';

const req = (t: string) => ({ messages: [{ role: 'user' as const, content: t }] });
const mk = (i: number, category: Pair['category'], label: Pair['label']): Pair => ({
  id: `${category}-${label}-${i.toString(16).padStart(10, '0')}`,
  dataset_version: 'v0.1',
  split: 'dev',
  label,
  category,
  domain: 'general',
  origin: 'template',
  source: 'generated:rule',
  seed_id: `s${String(i)}`,
  a: req(`a${String(i)}`),
  b: req(`b${String(i)}`),
});

// 100 number/reject, 5 unit/reuse, 2 negation/reject
const pairs = [
  ...Array.from({ length: 100 }, (_, i) => mk(i, 'number', 'reject')),
  ...Array.from({ length: 5 }, (_, i) => mk(200 + i, 'unit', 'reuse')),
  ...Array.from({ length: 2 }, (_, i) => mk(300 + i, 'negation', 'reject')),
];

describe('sampleForAudit', () => {
  it('is deterministic, unique, sized, and includes every small stratum in full', () => {
    const s = sampleForAudit(pairs, 30);
    expect(s.map((p) => p.id)).toEqual(sampleForAudit([...pairs].reverse(), 30).map((p) => p.id));
    expect(new Set(s.map((p) => p.id)).size).toBe(30);
    expect(s.filter((p) => p.category === 'unit')).toHaveLength(5);
    expect(s.filter((p) => p.category === 'negation')).toHaveLength(2);
  });

  it('returns everything when n exceeds the pool', () => {
    expect(sampleForAudit(pairs, 1000)).toHaveLength(pairs.length);
  });
});

describe('drawAuditSample', () => {
  it('excludes handwritten pairs, and adding them never changes the sample', () => {
    const hand = (i: number): Pair => ({
      ...mk(900 + i, 'number', 'reject'),
      origin: 'freeform',
      source: 'handwritten',
    });
    const before = drawAuditSample(pairs, 30).map((p) => p.id);
    const after = drawAuditSample([...pairs, hand(1), hand(2), hand(3)], 30).map((p) => p.id);
    expect(after).toEqual(before);
    expect(drawAuditSample([hand(1)], 30)).toEqual([]);
  });
});

describe('later audit rounds', () => {
  it('exclude pairs of earlier rounds by id and by content (a relabeled pair counts as audited)', () => {
    const first = drawAuditSample(pairs, 30);
    const relabeled = {
      ...mk(0, 'number', 'reuse'),
      a: first[0]?.a ?? req('x'),
      b: first[0]?.b ?? req('y'),
    };
    const second = drawAuditSample([...pairs, relabeled], 30, 'audit2', first);
    const firstIds = new Set(first.map((p) => p.id));
    expect(second.some((p) => firstIds.has(p.id))).toBe(false);
    expect(second.some((p) => p.id === relabeled.id)).toBe(false);
    expect(second).toHaveLength(30);
  });

  it('describeDiff names what differs besides the final message', () => {
    const a = { ...req('Why?'), system: 'x', model: 'm1' };
    const b = {
      messages: [{ role: 'assistant' as const, content: 'Postgres.' }, ...req('Why?').messages],
      system: 'x',
      model: 'm2',
    };
    expect(describeDiff(a, b)).toEqual([
      'model: A "m1" / B "m2"',
      'earlier conversation: A (none) / B assistant: Postgres.',
    ]);
    expect(describeDiff(a, a)).toEqual([]);
  });
});

describe('computeAgreement', () => {
  it('excludes skips from agreement and counts them separately; last answer wins', () => {
    const answers = latestAnswers([
      { pair_id: pairs[0]?.id ?? '', answer: 'reuse' }, // corrected below
      { pair_id: pairs[0]?.id ?? '', answer: 'reject' }, // agrees
      { pair_id: pairs[1]?.id ?? '', answer: 'reuse' }, // disagrees
      { pair_id: pairs[100]?.id ?? '', answer: 'skip' },
      { pair_id: 'gone-reject-0000000000', answer: 'reject' },
    ]);
    const a = computeAgreement(pairs, answers);
    expect([a.answered, a.agreed, a.skipped]).toEqual([2, 1, 1]);
    expect(a.unknownIds).toEqual(['gone-reject-0000000000']);
    expect(a.disagreements.map((d) => d.pair.id)).toEqual([pairs[1]?.id]);
    expect(a.groups.get('category: unit')).toEqual({ answered: 0, agreed: 0, skipped: 1 });
    expect(renderReport('v0.1', 30, a)).toMatch(/1\/2 = 50\.0%/);
  });
});

describe('wilson', () => {
  it('matches known values', () => {
    const [lo, hi] = wilson(90, 100);
    expect(lo).toBeCloseTo(0.8256, 3);
    expect(hi).toBeCloseTo(0.9448, 3);
    expect(wilson(0, 0)).toEqual([0, 1]);
  });
});
