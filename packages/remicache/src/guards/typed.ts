// "Typed" tokens: names, currencies, units, languages and formats that can fill a slot such as
// "convert X to Y" or "is X faster than Y". Shared by the direction guard.
import { isKnown, type Token } from '../text/analyze.js';
import {
  CURRENCIES,
  NAMES,
  NATURAL_LANGUAGES,
  OUTPUT_FORMATS,
  PROGRAMMING_LANGUAGES,
  SHORT_UNITS,
  STOPWORDS,
  UNITS,
} from '../text/lexicons.js';

export function typedValue(tk: Token): string | undefined {
  const t = tk.t;
  if (tk.punct || STOPWORDS.has(t)) return undefined;
  const lex =
    CURRENCIES.get(t) ??
    (SHORT_UNITS.has(t) ? undefined : UNITS.get(t)) ??
    NATURAL_LANGUAGES.get(t) ??
    PROGRAMMING_LANGUAGES.get(t) ??
    OUTPUT_FORMATS.get(t) ??
    NAMES.get(t);
  if (lex) return lex;
  if (tk.cap) return t;
  if (/^[a-z]{2,}$/.test(t) && !isKnown(t)) return t;
  return undefined;
}
