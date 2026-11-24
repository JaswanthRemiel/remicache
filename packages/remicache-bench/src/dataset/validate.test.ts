import { describe, expect, it } from 'vitest';
import { validatePairs } from './validate.js';

const req = (text: string) => ({ messages: [{ role: 'user', content: text }] });
const pair = (over: Record<string, unknown> = {}) => ({
  id: 'number-reject-0123456789',
  dataset_version: 'v0.1',
  split: 'dev',
  label: 'reject',
  category: 'number',
  domain: 'finance',
  origin: 'template',
  source: 'generated:rule',
  seed_id: 'fin-convert',
  a: req('Convert 5 USD to INR'),
  b: req('Convert 50 USD to INR'),
  ...over,
});

describe('validatePairs', () => {
  it('accepts a valid pair', () => {
    const r = validatePairs([{ split: 'dev', row: pair() }], 'v0.1');
    expect(r.errors).toEqual([]);
    expect(r.pairs).toHaveLength(1);
  });

  it('rejects schema errors, identical a/b, duplicates and split leaks', () => {
    const r = validatePairs(
      [
        { split: 'dev', row: pair({ label: 'maybe' }) },
        {
          split: 'dev',
          row: pair({ id: 'number-reject-aaaaaaaaaa', b: req('Convert 5 USD to INR') }),
        },
        { split: 'dev', row: pair({ id: 'number-reject-bbbbbbbbbb' }) },
        // same content as the previous row (reversed) -> duplicate; also leaks fin-convert into test
        {
          split: 'test',
          row: pair({
            id: 'number-reject-cccccccccc',
            split: 'test',
            a: req('Convert 50 USD to INR'),
            b: req('Convert 5 USD to INR'),
          }),
        },
        {
          split: 'test',
          row: pair({ id: 'number-reject-bbbbbbbbbb', split: 'dev', seed_id: 'x' }),
        },
      ],
      'v0.1',
    );
    const text = r.errors.join('\n');
    expect(text).toMatch(/row 0 \(dev\): label/);
    expect(text).toMatch(/aaaaaaaaaa: a and b are identical/);
    expect(text).toMatch(/cccccccccc: same a\/b as number-reject-bbbbbbbbbb/);
    expect(text).toMatch(/seed fin-convert appears in both dev and test/);
    expect(text).toMatch(/bbbbbbbbbb: split field "dev" but found in test/);
    expect(text).toMatch(/bbbbbbbbbb: duplicate id/);
  });

  it('warns on pending reviews', () => {
    const r = validatePairs([{ split: 'dev', row: pair({ review: 'pending' }) }], 'v0.1');
    expect(r.warnings).toHaveLength(1);
  });
});
