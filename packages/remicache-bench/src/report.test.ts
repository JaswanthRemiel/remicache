import { describe, expect, it } from 'vitest';
import { computeMetrics } from './metrics.js';
import {
  categoryBarsSvg,
  curveSvg,
  falseHitAt,
  familyOf,
  latestRuns,
  renderMarkdown,
} from './report.js';
import type { ResultFile } from './results.js';
import type { PairOutcome } from './runner.js';

const o = (
  id: string,
  label: 'reuse' | 'reject',
  category: PairOutcome['category'],
  hit: boolean,
): PairOutcome => ({
  id,
  label,
  category,
  domain: 'general',
  origin: 'template',
  hit,
  latency_a_ms: 1,
  latency_b_ms: 2,
  latency_samples_ms: { a: [1], b: [2] },
});
function result(threshold: number, created: string, hits: boolean[]): ResultFile {
  const outcomes = [
    o('a', 'reuse', 'paraphrase', hits[0] ?? false),
    o('b', 'reject', 'number', hits[1] ?? false),
    o('c', 'reject', 'negation', hits[2] ?? false),
  ];
  return {
    schema: 'remicache-bench/result@2',
    run_id: `${created}-reference-t${threshold.toFixed(2)}-dev`,
    created_at: created,
    system: {
      name: 'reference',
      label: `reference-t${threshold.toFixed(2)}`,
      config: { threshold },
    },
    mode: 'isolated',
    stream: false,
    protocol: { warmup_pairs: 0, repeats: 1 },
    dataset: {
      version: 'v0.1',
      split: 'dev',
      file_sha256: 'x',
      pairs_total: 3,
      pairs_run: 3,
      subset: 'all',
      pending_review: 2,
    },
    environment: {
      git_commit: 'abc',
      git_dirty: false,
      node: 'v24',
      platform: 'darwin',
      arch: 'arm64',
      packages: {},
    },
    metrics: computeMetrics(outcomes, { iterations: 50, seed: 1 }),
    outcomes,
  };
}

describe('falseHitAt', () => {
  const sweep = [
    { th: 0.95, fh: 0.9 },
    { th: 0.85, fh: 0.7 },
    { th: 0.6, fh: 0.4 },
  ];
  it('interpolates between adjacent sweep points and returns exact matches', () => {
    expect(falseHitAt(sweep, 0.9)).toBeCloseTo(0.8, 10);
    expect(falseHitAt(sweep, 0.85)).toBe(0.7);
    expect(falseHitAt(sweep, 0.7)).toBeCloseTo(0.52, 10);
  });
  it('returns null outside the swept range', () => {
    expect(falseHitAt(sweep, 0.99)).toBeNull();
    expect(falseHitAt(sweep, 0.5)).toBeNull();
    expect(falseHitAt([], 0.8)).toBeNull();
  });
});

describe('familyOf', () => {
  it('groups a sweep by system config, ignoring threshold and the default-threshold flag', () => {
    const a = result(0.8, '2026-01-01T00:00:00Z', []);
    const b = result(0.9, '2026-01-01T00:00:00Z', []);
    a.system.config = { threshold: 0.8, default_threshold: true, model: 'x' };
    b.system.config = { threshold: 0.9, default_threshold: false, model: 'x' };
    expect(familyOf(a)).toEqual(familyOf(b));
    expect(familyOf(a).label).toBe('reference');
  });
});

describe('report', () => {
  const runs = latestRuns([
    result(0.8, '2026-01-01T00:00:00Z', [true, true, true]),
    result(0.8, '2026-01-02T00:00:00Z', [true, true, false]), // newer run of the same config wins
    result(0.9, '2026-01-01T00:00:00Z', [true, false, false]),
  ]);

  it('keeps the latest run per configuration', () => {
    expect(runs.map((r) => r.created_at)).toEqual(['2026-01-02T00:00:00Z', '2026-01-01T00:00:00Z']);
  });

  it('renders summary, category mix, per-category and origin tables, and the draft warning', () => {
    const md = renderMarkdown(runs, { curve: 'charts/c.svg', categories: 'charts/b.svg' });
    expect(md).toMatch(/\| reference-t0\.80 \| 100\.0% /);
    expect(md).toMatch(/2 freeform pairs in this split are still pending review/);
    expect(md).toMatch(/\| number \| 100% \[100–100\] n=1 \| 0% \[0–0\] n=1 \|/);
    expect(md).toMatch(/## Templated vs freeform pairs/);
    expect(md).toMatch(/adversarial near-duplicate pairs, not representative traffic/);
    // one family (reference), two sweep points; TH is 100% at both, so 80% is not reached
    expect(md).toMatch(/\| reference \| 2 \| not reached \|/);
    expect(md).toMatch(/## Wording changes vs context\/params changes/);
    expect(md).toMatch(/\| 2\.0 \/ 2\.0 ms \(n=\d\) \|/); // hit latency column
    expect(md).toMatch(/!\[True hit rate vs false hit rate\]\(charts\/c\.svg\)/);
  });

  it('shows checker ablations only in the Ablation section, with checker latency', () => {
    const variant = (threshold: number, disabled: string[], hits: boolean[]): ResultFile => {
      const r = result(threshold, '2026-01-03T00:00:00Z', hits);
      const name = ['reference+remicache', ...disabled.map((d) => `no-${d}`)].join('-');
      r.system = {
        name,
        label: `${name}-t${threshold.toFixed(2)}`,
        config: { threshold, checker: { disabled } },
      };
      r.outcomes = r.outcomes.map((x) => ({
        ...x,
        checker: {
          verdict: x.hit ? 'reuse' : 'reject',
          stage: 'guards',
          reasons: [],
          latency_ms: [0.25],
        },
      }));
      return r;
    };
    const md = renderMarkdown(
      [
        ...runs,
        variant(0, [], [true, false, false]),
        variant(0.8, [], [true, false, false]),
        variant(0, ['numbers'], [true, true, false]),
      ],
      {},
    );
    const summary = md.slice(md.indexOf('## Summary'), md.indexOf('## Operating points'));
    expect(summary).toMatch(/reference\+remicache-t0\.00/);
    expect(summary).not.toMatch(/no-numbers/);
    expect(md).toMatch(/\| \*\*all on\*\* \|/);
    expect(md).toMatch(/\| no numbers \| .* \| 100\.0% \| 50\.0% \| \+0\.0 \| \+50\.0 \|/);
    expect(md).toMatch(/\| reference\+remicache-t0\.00 \| 0\.250 \| 0\.250 \| 3 \|/);
  });

  it('shows verifier variants in the Verifier modes section; only the main preset in the summary', () => {
    const v = (name: string, report: string, hits: boolean[]): ResultFile => {
      const r = result(0, '2026-01-04T00:00:00Z', hits);
      r.system = {
        name,
        label: `${name}-t0.00`,
        config: {
          threshold: 0,
          checker: { disabled: [], report, verifier: 'fake', verifier_threshold: 0.03 },
        },
      };
      r.outcomes = r.outcomes.map((x) => ({
        ...x,
        checker: {
          verdict: x.hit ? 'reuse' : 'reject',
          stage: 'verifier',
          reasons: [],
          latency_ms: [12],
        },
      }));
      return r;
    };
    const md = renderMarkdown(
      [
        ...runs,
        v('reference+remicache+verifier-balanced', 'main', [true, false, false]),
        v('reference+remicache+verifier-balanced-gray-h0.95', 'section', [true, true, false]),
      ],
      {},
    );
    const summary = md.slice(md.indexOf('## Summary'), md.indexOf('## Operating points'));
    expect(summary).toMatch(/verifier-balanced-t0\.00/);
    expect(summary).not.toMatch(/gray-h0\.95/);
    expect(md).toMatch(/## Verifier modes/);
    expect(md).toMatch(/\| reference\+remicache\+verifier-balanced-gray-h0\.95 \| 0\.03 \|/);
    expect(md).toMatch(/\| 100\.0% \| 2 \/ 0 \| 12\.00 \/ 12\.00 \| 12\.00 \|/);
  });

  it('lists pair errors and repeat disagreements, or says there are none', () => {
    expect(renderMarkdown(runs, {})).toMatch(/None: every pair in every run decided the same way/);
    const r = result(0.85, '2026-01-05T00:00:00Z', [true, false, false]);
    r.outcomes = r.outcomes.map((o, i) =>
      i === 1
        ? {
            ...o,
            hit_repeats: [true, false],
            error: 'hit decision differed between repeats (hit | miss)',
          }
        : o,
    );
    expect(renderMarkdown([r], {})).toMatch(/\| b \| reject \| hit, miss \| hit decision differed/);
  });

  it('renders well-formed SVG with one point per run and one bar per category', () => {
    const curve = curveSvg(runs, 'Sweep');
    expect(curve.match(/<circle/g)).toHaveLength(2);
    expect(curve).toMatch(/^<svg[^>]*role="img"/);
    const bars = categoryBarsSvg(runs[0] as ResultFile, 'Bars');
    expect(bars.match(/<title>/g)).toHaveLength(2);
    expect(bars).toMatch(/number: 100\.0% of 1 reject pairs/);
  });
});
