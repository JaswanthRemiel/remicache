import { type Analysis, isKnown, type Token } from '../text/analyze.js';
import {
  CASED_NAMES,
  CURRENCIES,
  FREQUENCY_WORDS,
  LENGTHS,
  MONTHS,
  NAMES,
  NATURAL_LANGUAGES,
  NEGATORS,
  OUTPUT_FORMATS,
  PERIOD_WORDS,
  PROGRAMMING_LANGUAGES,
  QUANTIFIERS,
  RELATIVE_DAYS,
  RELATIVE_MODIFIERS,
  STOPWORDS,
  TEMPORAL_MARKERS,
  TIME_UNITS,
  TONES,
  UNITS,
  WEEKDAYS,
} from '../text/lexicons.js';
import { isNumeric, isTimeOrDate } from '../text/numbers.js';
import { withinOneEdit } from '../text/vocabulary.js';
import { comparativeBase } from './comparatives.js';
import { type Guard, multisetDiff } from './util.js';

/** Words other guards own; the entity guard leaves them alone. */
const OWNED = [
  UNITS,
  TIME_UNITS,
  CURRENCIES,
  NEGATORS,
  QUANTIFIERS,
  WEEKDAYS,
  MONTHS,
  RELATIVE_DAYS,
  RELATIVE_MODIFIERS,
  PERIOD_WORDS,
  TEMPORAL_MARKERS,
  FREQUENCY_WORDS,
  PROGRAMMING_LANGUAGES,
  OUTPUT_FORMATS,
  NATURAL_LANGUAGES,
  TONES,
  LENGTHS,
];
const owned = (t: string) => OWNED.some((m) => m.has(t));

/** The entity a token names, or undefined for ordinary words. See docs/METHODOLOGY.md. */
export function entityOf(tk: Token): string | undefined {
  const t = tk.t;
  const cased = CASED_NAMES[tk.orig];
  if (cased) return cased;
  const name = NAMES.get(t);
  if (name) return name;
  if (tk.punct || t.length < 2 || STOPWORDS.has(t) || owned(t)) return undefined;
  if (isNumeric(t) || isTimeOrDate(t)) return undefined;
  if (comparativeBase(t)) return undefined;
  // Shape: letters with digits (gpt4o, iphone15), inner capitals (iPhone), dotted names (next.js).
  if (/\p{L}/u.test(t) && /\d/.test(t)) return t;
  if (/^\p{L}+\p{Lu}/u.test(tk.orig)) return t;
  if (/[\p{L}][._@/][\p{L}]/u.test(t)) return t;
  if (tk.cap) return t;
  if (/^\p{L}+$/u.test(t) && !isKnown(t)) return t;
  return undefined;
}

function entitiesOf(a: Analysis): string[] {
  const out = new Set<string>();
  for (const tk of a.tokens) {
    const e = entityOf(tk);
    if (e) out.add(e);
  }
  for (const q of a.quotes) out.add(`"${q}"`);
  return [...out];
}

/** Two spellings of one unfamiliar word (1 edit, 5+ letters, same first letter, not both real words). */
function typoPair(x: string, y: string): boolean {
  return (
    x.length >= 5 &&
    y.length >= 5 &&
    /^[a-z]+$/.test(x) &&
    /^[a-z]+$/.test(y) &&
    x[0] === y[0] &&
    !(isKnown(x) && isKnown(y)) &&
    withinOneEdit(x, y)
  );
}

/**
 * Entities must match in both directions: a changed name ("goa" vs "kerala") or an added one
 * ("hotels in goa" vs "hotels in goa near calangute") is a different question.
 */
export const entitiesGuard: Guard = (a, b, opts) => {
  // A word that is an entity in one message counts as one in the other ("Apple" vs "apple").
  const ea = entitiesOf(a);
  const eb = entitiesOf(b);
  const both = new Set([...ea, ...eb]);
  const present = (x: Analysis) =>
    [...both].filter(
      (e) =>
        x.tokens.some((tk) => tk.t === e || entityOf(tk) === e) ||
        x.quotes.some((q) => `"${q}"` === e),
    );
  let { onlyA, onlyB } = multisetDiff(present(a), present(b));
  if (opts.typoTolerance) {
    // A misspelt word matches its counterpart in the other message, entity or not.
    const words = (x: Analysis) => x.tokens.map((tk) => tk.t);
    const wa = words(a);
    const wb = words(b);
    onlyA = onlyA.filter((x) => !wb.some((y) => y !== x && typoPair(x, y)));
    onlyB = onlyB.filter((y) => !wa.some((x) => x !== y && typoPair(y, x)));
  }
  if (onlyA.length === 0 && onlyB.length === 0) return undefined;
  const side = (xs: string[]) => (xs.length ? xs.join(', ') : '(none)');
  return { code: 'ENTITY_MISMATCH', detail: `${side(onlyA)} vs ${side(onlyB)}` };
};
