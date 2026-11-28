import type { Analysis } from '../text/analyze.js';
import { CURRENCIES, SHORT_UNITS, TIME_UNITS, UNITS } from '../text/lexicons.js';
import { isNumeric, parseNumbers } from '../text/numbers.js';
import { compareFeatures, type Guard } from './util.js';

const POUND_AS_CURRENCY = new Set(['£', 'gbp', 'sterling', 'british', 'uk']);

/** Canonical units and currencies mentioned in a message. */
export function unitsOf(a: Analysis): string[] {
  const words = a.tokens.map((tk) => tk.t);
  const numbers = parseNumbers(a.tokens);
  const out: string[] = numbers.flatMap((m) => (m.unit ? [m.unit] : []));
  const numberEnds = new Set(numbers.map((m) => m.end));
  const poundIsCurrency = words.some((w) => POUND_AS_CURRENCY.has(w) || CURRENCIES.has(w));
  for (const [i, w] of words.entries()) {
    const afterNumber = numberEnds.has(i - 1) || (i > 0 && isNumeric(words[i - 1] ?? ''));
    if ((w === 'c' || w === 'f') && /^degrees?$/.test(words[i - 1] ?? '')) {
      out.push(w === 'c' ? 'celsius' : 'fahrenheit'); // "degrees C"
      continue;
    }
    const cur = CURRENCIES.get(w);
    if (cur) {
      out.push(cur);
      continue;
    }
    const unit = UNITS.get(w);
    if (unit && (!SHORT_UNITS.has(w) || afterNumber)) {
      out.push(unit === 'lb' && poundIsCurrency && /^pound/.test(w) ? 'gbp' : unit);
      continue;
    }
    const time = TIME_UNITS.get(w);
    if (time && afterNumber) out.push(time);
  }
  return out;
}

/** Units and currencies must match: "5 km" ≠ "5 miles", "$" = "usd" = "dollars". */
export const unitsGuard: Guard = (a, b) => compareFeatures('UNIT_MISMATCH', unitsOf(a), unitsOf(b));
