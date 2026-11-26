import { describe, expect, it } from 'vitest';
import type { RequestShape } from 'remicache-bench';
import { inheritSplits, nearDuplicateReport, pairText, type Vectors } from './near-dup.js';

const req = (t: string): RequestShape => ({ messages: [{ role: 'user', content: t }] });
const pair = (seed_id: string, origin: 'template' | 'freeform', a: string, b: string) => ({
  seed_id,
  origin,
  a: req(a),
  b: req(b),
});
// Unit vectors at chosen angles: cos(x, y) = cos(angle difference).
const at = (deg: number) =>
  Float32Array.from([Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]);
const v: Vectors = new Map([
  ['git keep', at(0)],
  ['git discard', at(90)],
  ['git keep 2', at(10)], // cos 10° = 0.985
  ['git discard 2', at(95)], // cos 5° = 0.996
  ['far', at(60)], // cos 60° = 0.5
]);

describe('near-duplicate rules', () => {
  const tpl = pair('code-git-undo', 'template', 'git keep', 'git discard');
  const dup = pair('ff-h01', 'freeform', 'git discard 2', 'git keep 2'); // swapped orientation
  const other = pair('ff-h02', 'freeform', 'git keep 2', 'far');

  it('joins message contents for context pairs', () => {
    expect(
      pairText({
        messages: [
          { role: 'user', content: 'x' },
          { role: 'user', content: 'y' },
        ],
      }),
    ).toBe('x\ny');
  });

  it('a freeform pair inherits the split of an earlier near-duplicate, in either orientation', () => {
    const splits = new Map<string, 'dev' | 'test'>([
      ['code-git-undo', 'dev'],
      ['ff-h01', 'test'],
      ['ff-h02', 'test'],
    ]);
    const out = inheritSplits([tpl, dup, other], splits, v);
    expect(out.get('ff-h01')?.split).toBe('dev');
    expect(out.has('ff-h02')).toBe(false); // only one side matches
  });

  it('never moves an earlier pair because of a later one', () => {
    const splits = new Map<string, 'dev' | 'test'>([
      ['ff-h01', 'dev'],
      ['ff-h03', 'test'],
    ]);
    const later = pair('ff-h03', 'freeform', 'git keep', 'git discard');
    const out = inheritSplits([dup, later], splits, v);
    expect(out.has('ff-h01')).toBe(false);
    expect(out.get('ff-h03')?.split).toBe('dev');
  });

  it('errors on cross-split pair matches and warns on one-side matches', () => {
    const r = nearDuplicateReport(
      [
        { ...tpl, split: 'test' },
        { ...dup, split: 'dev' },
        { ...other, split: 'test' },
      ],
      v,
    );
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain('ff-h01 (dev) near-duplicates code-git-undo (test)');
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('ff-h02 (test) side A');
  });
});
