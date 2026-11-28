import type { Analysis } from '../text/analyze.js';
import {
  CURRENCIES,
  NUMERIC_ONLY_QUANTIFIERS,
  PERIOD_WORDS,
  QUANTIFIERS,
} from '../text/lexicons.js';
import { isNumeric } from '../text/numbers.js';
import { compareFeatures, type Guard } from './util.js';

export function quantifiersOf(a: Analysis): string[] {
  const w = a.tokens.map((tk) => tk.t);
  const out: string[] = [];
  for (const [i, t] of w.entries()) {
    const q = QUANTIFIERS.get(t);
    if (!q) continue;
    const next = w[i + 1] ?? '';
    if (NUMERIC_ONLY_QUANTIFIERS.has(t) && !isNumeric(next) && !CURRENCIES.has(next)) continue;
    if ((t === 'many' || t === 'much') && w[i - 1] === 'how') continue; // a question, not a quantity
    if ((t === 'each' || t === 'every') && PERIOD_WORDS.has(next)) continue; // "each night": a frequency
    out.push(q);
  }
  return out;
}

/** Quantifiers and bounds must match: "all" ≠ "some", "at least 4" ≠ "at most 4", "every" = "all". */
export const quantifiersGuard: Guard = (a, b) =>
  compareFeatures('QUANTIFIER_MISMATCH', quantifiersOf(a), quantifiersOf(b));
