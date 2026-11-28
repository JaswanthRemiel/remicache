// Number parsing for the numbers and units guards: digits with Western or Indian separators,
// decimals, number words, scales (thousand, lakh, crore, million), glued suffixes (50k, 3bn,
// 2.5m with a currency), ordinals, percentages, ranges and decades. Dates and times are left to
// the temporal guard.
import type { Token } from './analyze.js';
import {
  CURRENCIES,
  NUMBER_SUFFIXES,
  ORDINAL_WORDS,
  SCALE_WORDS,
  SMALL_NUMBERS,
  TIME_UNITS,
  UNITS,
} from './lexicons.js';

export type NumberKind = 'cardinal' | 'ordinal' | 'percent' | 'decade' | 'version' | 'times';

export interface NumberMention {
  value: number | string;
  kind: NumberKind;
  /** Index of the token that ends the mention (the unit, if any, comes after it). */
  end: number;
  /** A unit glued to the digits ("5km"), canonical. */
  unit?: string;
}

const DIGITS = /^(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d+)?$/;
const GLUED = /^(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d+)?([a-z°/]+)$/;
const RANGE = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/;
const VERSION = /^v?\d+(?:\.\d+){2,}$/;
const TIME_OR_DATE =
  /^\d{1,2}:\d{2}(?::\d{2})?(?:am|pm)?$|^\d{1,2}(?:am|pm)$|^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/;
const AMPM = new Set(['am', 'pm', 'a.m', 'p.m']);
const PERCENT = new Set(['%', 'percent', 'per cent', 'pct', 'percentage']);
const ONE_AS_PRONOUN = new Set([
  'which',
  'this',
  'that',
  'the',
  'each',
  'any',
  'every',
  'no',
  'some',
  'another',
  'a',
  'other',
  'little',
  'only',
  'favorite',
  'favourite',
  'right',
  'new',
  'old',
  'best',
  'better',
]);

export function parseDigits(intPart: string, frac = ''): number {
  return Number(intPart.replace(/,/g, '') + frac);
}

export function isTimeOrDate(t: string): boolean {
  return TIME_OR_DATE.test(t);
}

export function hasCurrency(tokens: Token[]): boolean {
  return tokens.some((tk) => CURRENCIES.has(tk.t));
}

/** Canonical unit for a glued suffix, or undefined. */
export function suffixUnit(suffix: string): string | undefined {
  return UNITS.get(suffix) ?? TIME_UNITS.get(suffix);
}

const round = (v: number) => Number(v.toPrecision(12));

/** True if the token is a number (digits or a number word). */
export function isNumeric(t: string): boolean {
  return (
    DIGITS.test(t) ||
    GLUED.test(t) ||
    RANGE.test(t) ||
    t in SMALL_NUMBERS ||
    t in SCALE_WORDS ||
    /^\d/.test(t)
  );
}

export function parseNumbers(tokens: Token[]): NumberMention[] {
  const out: NumberMention[] = [];
  const currency = hasCurrency(tokens);
  const words = tokens.map((tk) => tk.t);
  const pushPercentAware = (value: number, kind: NumberKind, end: number, unit?: string) => {
    const next = words[end + 1];
    if (kind === 'cardinal' && next !== undefined && PERCENT.has(next))
      out.push({ value: round(value), kind: 'percent', end: end + 1 });
    else
      out.push({
        value: typeof value === 'number' ? round(value) : value,
        kind,
        end,
        ...(unit ? { unit } : {}),
      });
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i] ?? '';
    if (isTimeOrDate(w)) continue;
    if (/^\d/.test(w) && AMPM.has(words[i + 1] ?? '')) {
      i++;
      continue;
    }
    if (VERSION.test(w)) {
      out.push({ value: w.replace(/^v/, ''), kind: 'version', end: i });
      continue;
    }
    let m = RANGE.exec(w);
    if (m) {
      out.push({ value: round(Number(m[1])), kind: 'cardinal', end: i });
      pushPercentAware(Number(m[2]), 'cardinal', i);
      continue;
    }
    m = DIGITS.exec(w) ?? GLUED.exec(w);
    if (m) {
      let value = parseDigits(m[1] ?? '', m[2] ?? '');
      const suffix = m[3];
      let kind: NumberKind = 'cardinal';
      let unit: string | undefined;
      if (suffix !== undefined) {
        if (/^(st|nd|rd|th)$/.test(suffix)) kind = 'ordinal';
        else if (suffix === 's' && /^\d{4}$/.test(m[1] ?? '')) kind = 'decade';
        else if (suffix === 'x') kind = 'times';
        else if (suffix === 'm' && currency) value *= 1e6;
        else if (NUMBER_SUFFIXES[suffix] !== undefined) value *= NUMBER_SUFFIXES[suffix];
        else unit = suffixUnit(suffix);
        if (
          kind === 'cardinal' &&
          suffix !== 'm' &&
          unit === undefined &&
          NUMBER_SUFFIXES[suffix] === undefined
        )
          continue; // an identifier like "4g" or "a1b2" that isn't a number we understand
      }
      // "2 million", "1.5 lakh", "3 thousand"
      let end = i;
      while (suffix === undefined && SCALE_WORDS[words[end + 1] ?? ''] !== undefined) {
        value *= SCALE_WORDS[words[end + 1] ?? ''] ?? 1;
        end++;
      }
      pushPercentAware(value, kind, end, unit);
      i = end;
      continue;
    }
    if (ORDINAL_WORDS[w] !== undefined) {
      // "second" right after a number is the time unit.
      if (w === 'second' && i > 0 && isNumeric(words[i - 1] ?? '')) continue;
      out.push({ value: ORDINAL_WORDS[w], kind: 'ordinal', end: i });
      continue;
    }
    // Number words: "twenty-one", "one hundred and five", "a thousand", "five lakh".
    const startsWords =
      SMALL_NUMBERS[w] !== undefined ||
      w.split('-').every((p) => SMALL_NUMBERS[p] !== undefined) ||
      (w === 'a' && SCALE_WORDS[words[i + 1] ?? ''] !== undefined && words[i + 1] !== 'hundred') ||
      (w === 'a' && words[i + 1] === 'hundred');
    if (!startsWords) continue;
    const andAHalf = (k: number) =>
      words[k + 1] === 'and' && words[k + 2] === 'a' && words[k + 3] === 'half';
    if (
      w === 'one' &&
      !andAHalf(i) &&
      (ONE_AS_PRONOUN.has(words[i - 1] ?? '') || words[i + 1] === 'another')
    )
      continue;
    let total = 0;
    let current = 0;
    let end = i - 1;
    for (let j = i; j < words.length; j++) {
      const x = words[j] ?? '';
      const parts = x.split('-');
      if (x === 'a' && j === i) {
        current = 1;
      } else if (parts.every((p) => SMALL_NUMBERS[p] !== undefined)) {
        current += parts.reduce((s, p) => s + (SMALL_NUMBERS[p] ?? 0), 0);
      } else if (x === 'hundred') {
        current = (current || 1) * 100;
      } else if (SCALE_WORDS[x] !== undefined) {
        total += (current || 1) * (SCALE_WORDS[x] ?? 1);
        current = 0;
      } else if (
        x === 'and' &&
        j > i &&
        (words[j + 1] ?? '-').split('-').every((p) => SMALL_NUMBERS[p] !== undefined)
      ) {
        continue;
      } else break;
      end = j;
    }
    if (end < i) continue;
    if (AMPM.has(words[end + 1] ?? '')) {
      i = end + 1; // "nine am" is a time, compared by the temporal guard
      continue;
    }
    if (andAHalf(end)) {
      current += 0.5; // "one and a half"
      end += 3;
    }
    pushPercentAware(total + current, 'cardinal', end);
    i = end;
  }
  return out;
}

/** Stable string key for comparing mentions as multisets. */
export function numberKey(m: NumberMention): string {
  return `${m.kind}:${String(m.value)}`;
}
