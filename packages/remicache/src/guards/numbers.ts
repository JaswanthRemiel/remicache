import { numberKey, parseNumbers } from '../text/numbers.js';
import { compareFeatures, type Guard } from './util.js';

const show = (k: string) => {
  const [kind, value] = k.split(/:(.*)/s);
  return kind === 'cardinal' ? (value ?? k) : `${value ?? ''} (${kind ?? ''})`;
};

/** Numbers must match by value and kind: "5" = "five", "1,00,000" = "100k", "5" ≠ "50". */
export const numbersGuard: Guard = (a, b) =>
  compareFeatures(
    'NUMBER_MISMATCH',
    parseNumbers(a.tokens).map(numberKey),
    parseNumbers(b.tokens).map(numberKey),
    show,
  );
