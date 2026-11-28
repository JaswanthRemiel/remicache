import type { Analysis } from '../text/analyze.js';
import {
  AMBIGUOUS_NATURAL,
  AMBIGUOUS_PROGRAMMING,
  CODE_CONTEXT,
  LENGTHS,
  NATURAL_LANGUAGES,
  OUTPUT_FORMATS,
  PROGRAMMING_LANGUAGES,
  TONES,
} from '../text/lexicons.js';
import { compareFeatures, type Guard } from './util.js';

const LANGUAGE_CONTEXT = new Set(['in', 'into', 'to', 'from', 'using', 'with', 'via']);

export function targetsOf(a: Analysis): string[] {
  const tks = a.tokens;
  const out: string[] = [];
  for (const [i, tk] of tks.entries()) {
    const t = tk.t;
    const prev = tks[i - 1]?.t ?? '';
    const next = tks[i + 1]?.t ?? '';
    const prog = /^degrees?$/.test(prev) ? undefined : PROGRAMMING_LANGUAGES.get(t); // "degrees C"
    if (prog) {
      const inContext =
        !AMBIGUOUS_PROGRAMMING.has(t) ||
        tk.cap ||
        LANGUAGE_CONTEXT.has(prev) ||
        CODE_CONTEXT.has(next) ||
        CODE_CONTEXT.has(prev);
      if (inContext) {
        out.push(`lang:${prog}`);
        continue;
      }
    }
    const nat = NATURAL_LANGUAGES.get(t);
    if (nat && (!AMBIGUOUS_NATURAL.has(t) || tk.cap || LANGUAGE_CONTEXT.has(prev))) {
      out.push(`language:${nat}`);
      continue;
    }
    const fmt = OUTPUT_FORMATS.get(t);
    if (fmt) {
      out.push(`format:${fmt}`);
      continue;
    }
    const tone = TONES.get(t);
    if (tone) {
      out.push(`tone:${tone}`);
      continue;
    }
    const len = LENGTHS.get(t);
    if (len) out.push(`length:${len}`);
  }
  return out;
}

/** The requested target must match: programming language, output format, natural language, tone, length. */
export const targetFormatGuard: Guard = (a, b) =>
  compareFeatures('TARGET_MISMATCH', targetsOf(a), targetsOf(b), (k) => k.replace(':', ' '));
