import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyze } from '../text/analyze.js';
import { parseNumbers } from '../text/numbers.js';
import { run } from './helpers.test-util.js';
import { numbersGuard } from './numbers.js';

const values = (t: string) =>
  parseNumbers(analyze(t, { typoTolerance: true }).tokens).map((m) => m.value);

describe('numbers guard', () => {
  run(numbersGuard, [
    ['I have 5 apples', 'I have five apples', 'pass'],
    ['budget 100k', 'budget 100,000', 'pass'],
    ['budget 1,00,000', 'budget 100000', 'pass'],
    ['1 lakh rupees', '100000 rupees', 'pass'],
    ['2.5 crore', '25000000', 'pass'],
    ['twenty-one days', '21 days', 'pass'],
    ['one hundred and five', '105', 'pass'],
    ['a thousand words', '1000 words', 'pass'],
    ['the 3rd item', 'the third item', 'pass'],
    ['10% off', '10 percent off', 'pass'],
    ['$2.5m raise', '$2,500,000 raise', 'pass'],
    ['which one is better', 'which is better', 'pass'],
    ['a one-and-a-half-ton AC', 'a 1.5-ton AC', 'pass'],
    ['a 3-day trip', 'a 7-day trip', 'reject'],
    ['wake me at nine am', 'wake me at 9 am', 'pass'],
    ['5 apples', '50 apples', 'reject'],
    ['5 apples', '5.5 apples', 'reject'],
    ['the 3rd item', '3 items', 'reject'],
    ['10% off', '10 off', 'reject'],
    ['between 5 and 10', 'between 5 and 12', 'reject'],
    ['5-10 people', '5-12 people', 'reject'],
    ['python 3.11.2', 'python 3.11.4', 'reject'],
    ['the 1990s', 'in 1990', 'reject'],
    ['meet at 5pm', 'meet at 5 pm', 'pass'], // times belong to the temporal guard
  ]);
});

describe('number parsing (property-based)', () => {
  const western = (n: number) => n.toLocaleString('en-US');
  const indian = (n: number) => n.toLocaleString('en-IN');
  it('digits, Western and Indian separators all parse to the same value', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 999_999_999 }), (n) => {
        for (const s of [String(n), western(n), indian(n)])
          expect(values(`about ${s} units`)).toEqual([n]);
      }),
    );
  });
  it('k suffix equals thousands', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 9999 }), (n) => {
        expect(values(`${String(n)}k`)).toEqual([n * 1000]);
      }),
    );
  });
  it('decimals keep their value', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99999 }), fc.integer({ min: 1, max: 99 }), (i, f) => {
        const s = `${String(i)}.${String(f).padStart(2, '0')}`;
        expect(values(`cost ${s}`)).toEqual([Number(s)]);
      }),
    );
  });
  const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const TEENS = [
    'ten',
    'eleven',
    'twelve',
    'thirteen',
    'fourteen',
    'fifteen',
    'sixteen',
    'seventeen',
    'eighteen',
    'nineteen',
  ];
  const TENS = [
    '',
    '',
    'twenty',
    'thirty',
    'forty',
    'fifty',
    'sixty',
    'seventy',
    'eighty',
    'ninety',
  ];
  const words = (n: number): string => {
    if (n >= 1000)
      return `${words(Math.floor(n / 1000))} thousand${n % 1000 ? ' ' + words(n % 1000) : ''}`;
    if (n >= 100)
      return `${ONES[Math.floor(n / 100)] ?? ''} hundred${n % 100 ? ' and ' + words(n % 100) : ''}`;
    if (n >= 20)
      return `${TENS[Math.floor(n / 10)] ?? ''}${n % 10 ? '-' + (ONES[n % 10] ?? '') : ''}`;
    if (n >= 10) return TEENS[n - 10] ?? '';
    return ONES[n] ?? '';
  };
  it('number words parse to their value', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999_999 }), (n) => {
        expect(values(`exactly ${words(n)} items`)).toEqual([n]);
      }),
    );
  });
});
