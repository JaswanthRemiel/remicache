import { describe, expect, it } from 'vitest';
import { validatePairs } from 'remicache-bench';
import { buildDataset } from './generate.js';
import { loadInputs, type Inputs } from './inputs.js';

const inputs = loadInputs();

describe('buildDataset (real seeds)', () => {
  const { pairs } = buildDataset(inputs, 'v0.1');

  it('is deterministic', () => {
    expect(JSON.stringify(buildDataset(loadInputs(), 'v0.1').pairs)).toBe(JSON.stringify(pairs));
  });

  it('passes the validator (schema, unique ids, no duplicates, no seed in both splits)', () => {
    const r = validatePairs(
      pairs.map((p) => ({ split: p.split, row: p })),
      'v0.1',
    );
    expect(r.errors).toEqual([]);
  });

  it('puts most freeform pairs in test', () => {
    const ff = pairs.filter((p) => p.origin === 'freeform');
    expect(ff.length).toBeGreaterThan(0);
    expect(ff.filter((p) => p.split === 'test').length / ff.length).toBeGreaterThanOrEqual(0.7);
  });

  it('keeps claude.ai drafts in their own split stream (adding them moves no other pair)', () => {
    const without = buildDataset(
      { ...inputs, freeform: inputs.freeform.filter((f) => f.author !== 'claude-ai-draft') },
      'v0.1',
    ).pairs;
    expect(without.length).toBeLessThan(pairs.length);
    const split = new Map(pairs.map((p) => [p.id, p.split]));
    expect(without.filter((p) => split.get(p.id) !== p.split)).toEqual([]);
  });

  it('params pairs: no temperature-only changes, tools only where relevant, one-sentence label by direction', () => {
    const params = pairs.filter((p) => p.category === 'params');
    const temp = (r: (typeof params)[number]['a']) => r.params?.temperature;
    expect(params.filter((p) => temp(p.a) !== temp(p.b))).toEqual([]);
    expect(
      params
        .filter((p) => p.a.tools ?? p.b.tools)
        .map((p) => [p.seed_id, p.label])
        .sort(),
    ).toEqual([
      ['fin-convert-usd', 'reject'],
      ['travel-weather', 'reject'],
    ]);
    const short = params.filter((p) =>
      /one short sentence/.test((p.a.system ?? '') + (p.b.system ?? '')),
    );
    expect(short.length).toBeGreaterThan(0);
    for (const p of short)
      expect(p.label).toBe(p.a.system?.includes('one short sentence') ? 'reuse' : 'reject');
  });

  it('labels a covered alternative reuse only when the covering side is cached', () => {
    const d = pairs.filter(
      (p) =>
        p.seed_id === 'code-list-dedupe' &&
        p.perturbation?.to.includes('without keeping') !==
          p.perturbation?.from.includes('without keeping'),
    );
    expect(d).toHaveLength(1);
    for (const p of d)
      expect(p.label).toBe(p.perturbation?.from === 'while keeping' ? 'reuse' : 'reject');
  });

  it('deleting a freeform draft (review: deleted) never moves another pair', () => {
    const split = new Map(pairs.map((p) => [p.id, p.split]));
    for (const id of inputs.freeform.filter((f) => f.review !== 'deleted').map((f) => f.id)) {
      const after = buildDataset(
        {
          ...inputs,
          freeform: inputs.freeform.map((f) =>
            f.id === id ? { ...f, review: 'deleted' as const } : f,
          ),
        },
        'v0.1',
      ).pairs;
      expect(after).toHaveLength(pairs.length - 1);
      expect(after.filter((p) => split.get(p.id) !== p.split)).toEqual([]);
    }
  });

  it('covers every category with reject pairs and both splits', () => {
    const cats = new Set(pairs.filter((p) => p.label === 'reject').map((p) => p.category));
    expect([...cats].sort()).toEqual([
      'comparative',
      'context',
      'direction',
      'entity',
      'negation',
      'number',
      'params',
      'quantifier',
      'target_format',
      'temporal',
      'unit',
    ]);
    expect(new Set(pairs.map((p) => p.split))).toEqual(new Set(['dev', 'test']));
  });
});

describe('buildDataset (small inputs)', () => {
  const small: Inputs = {
    templates: [
      {
        id: 'fx',
        domain: 'finance',
        text: 'Convert [[number:5|50|=five]] USD to INR',
        variants: [{ text: 'Convert 5 INR to USD', category: 'direction', label: 'reject' }],
      },
    ],
    contexts: [
      {
        id: 'ctx',
        domain: 'general',
        final: 'And the second one?',
        histories: [
          { messages: [{ role: 'user', content: 'Two cities?' }] },
          { messages: [{ role: 'user', content: 'Two frameworks?' }] },
          { messages: [{ role: 'user', content: 'two cities' }], same_as: 0 },
        ],
        variants: [],
      },
    ],
    freeform: [],
  };

  it('labels slot alternatives reject, synonyms reuse, and context by history equivalence', () => {
    const { pairs } = buildDataset(small, 'v0.1');
    const summary = pairs
      .filter((p) => p.category !== 'params')
      .map((p) => `${p.category}/${p.label}`)
      .sort();
    expect(summary).toEqual([
      'context/reject', // h0 vs h1
      'context/reject', // h1 vs h2 (h2 is equivalent to h0)
      'context/reuse', // h0 vs h2
      'direction/reject',
      'number/reject',
      'number/reuse',
    ]);
    const num = pairs.find((p) => p.category === 'number' && p.label === 'reject');
    const texts = [num?.a.messages[0]?.content, num?.b.messages[0]?.content].sort();
    expect(texts).toEqual(['Convert 5 USD to INR', 'Convert 50 USD to INR']);
  });

  it('rejects a same_as that points forward', () => {
    const bad = structuredClone(small);
    const h = bad.contexts[0]?.histories[0];
    if (h) h.same_as = 2;
    expect(() => buildDataset(bad, 'v0.1')).toThrow(/same_as/);
  });
});
