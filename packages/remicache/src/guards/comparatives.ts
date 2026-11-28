import type { Analysis } from '../text/analyze.js';
import { IRREGULAR_COMPARATIVES, NOT_COMPARATIVES, SCALES, STOPWORDS } from '../text/lexicons.js';
import { vocabulary } from '../text/vocabulary.js';
import { compareFeatures, type Guard } from './util.js';

/** Base adjective of a regular -er/-est form whose stem is a word, e.g. "cheaper" -> "cheap". */
export function comparativeBase(w: string): [string, 'comp' | 'sup'] | undefined {
  const irregular = IRREGULAR_COMPARATIVES[w];
  if (irregular) return irregular;
  if (NOT_COMPARATIVES.has(w) || w.length < 5) return undefined;
  const degree = w.endsWith('est') ? 'sup' : w.endsWith('er') ? 'comp' : undefined;
  if (!degree) return undefined;
  const stemmed = w.slice(0, degree === 'sup' ? -3 : -2);
  const vocab = vocabulary();
  const candidates = [
    stemmed, // cheap-er
    stemmed + 'e', // larg-er -> large
    stemmed.endsWith('i') ? stemmed.slice(0, -1) + 'y' : '', // easi-er -> easy
    /(.)\1$/.test(stemmed) ? stemmed.slice(0, -1) : '', // bigg-er -> big
  ];
  const base = candidates.find((c) => c.length >= 3 && (c in SCALES || vocab.has(c)));
  return base ? [base, degree] : undefined;
}

const key = (base: string, dir: 1 | -1, degree: 'comp' | 'sup') => {
  const [scale, sign] = SCALES[base] ?? [base, 1];
  return `${scale}:${dir * sign > 0 ? '+' : '-'}:${degree}`;
};

export function comparativesOf(a: Analysis): string[] {
  const w = a.tokens.map((tk) => tk.t);
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const t = w[i] ?? '';
    if (t === 'more' || t === 'less' || t === 'most' || t === 'least' || t === 'fewer') {
      const next = w[i + 1];
      const dir = t === 'more' || t === 'most' ? 1 : -1;
      const degree = t === 'most' || t === 'least' ? 'sup' : 'comp';
      if (next && /^[a-z]+$/.test(next) && !STOPWORDS.has(next)) {
        out.push(key(next, dir, degree));
        i++;
      } else out.push(key('amount', dir, degree));
      continue;
    }
    const c = comparativeBase(t);
    if (c) out.push(key(c[0], 1, c[1]));
  }
  return out;
}

/** Comparatives must match: "cheaper" = "less expensive", "cheapest" ≠ "most expensive". */
export const comparativesGuard: Guard = (a, b) =>
  compareFeatures('COMPARATIVE_MISMATCH', comparativesOf(a), comparativesOf(b));
