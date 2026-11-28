import type { Analysis } from '../text/analyze.js';
import { NEGATORS, OPPOSITES, STOPWORDS } from '../text/lexicons.js';
import { vocabulary } from '../text/vocabulary.js';
import { compareFeatures, type Guard, stem } from './util.js';

interface Negation {
  kind: string;
  scope: Set<string>;
}

/** "unsafe" -> "safe": an un- prefix on a real word of 4+ letters reads as "not <word>". */
export function unPrefixed(w: string): string | undefined {
  if (!w.startsWith('un') || NEGATORS.has(w)) return undefined;
  const base = w.slice(2);
  return base.length >= 4 && vocabulary().has(base) ? base : undefined;
}

/**
 * Negators with the content words they apply to. Contractions are already expanded ("can't" ->
 * "can not"), and phrases like "not only" or "no more than" are merged tokens, so they don't count.
 * "unsafe" counts as "not safe".
 */
export function negationsOf(a: Analysis): Negation[] {
  const out: Negation[] = [];
  const tks = a.tokens;
  for (const [i, tk] of tks.entries()) {
    const un = unPrefixed(tk.t);
    if (un) {
      out.push({ kind: 'not', scope: new Set([stem(un)]) });
      continue;
    }
    const kind = NEGATORS.get(tk.t);
    if (!kind) continue;
    const scope = new Set<string>();
    for (let j = i + 1; j < tks.length && scope.size < 3; j++) {
      const n = tks[j];
      if (!n || n.punct) break;
      if (NEGATORS.has(n.t)) break;
      if (STOPWORDS.has(n.t)) continue;
      scope.add(stem(n.t));
    }
    out.push({ kind, scope });
  }
  return out;
}

/** Signs used per axis of opposites, e.g. safety: {+1}. */
function polarities(a: Analysis): Map<string, Set<number>> {
  const m = new Map<string, Set<number>>();
  for (const tk of a.tokens) {
    const o = OPPOSITES[tk.t];
    if (!o) continue;
    const s = m.get(o[0]) ?? new Set<number>();
    s.add(o[1]);
    m.set(o[0], s);
  }
  return m;
}

/**
 * Negation must match: same negators, applied to overlapping words ("keep X, not Y" ≠ "keep Y,
 * not X"), and no opposite words on a shared axis ("safe" vs "risky", "enable" vs "disable").
 */
export const negationGuard: Guard = (a, b) => {
  const na = negationsOf(a);
  const nb = negationsOf(b);
  const byKind = compareFeatures(
    'NEGATION_MISMATCH',
    na.map((n) => n.kind),
    nb.map((n) => n.kind),
  );
  if (byKind) return byKind;
  for (const [i, x] of na.entries()) {
    const y = nb[i];
    if (!y || x.scope.size === 0 || y.scope.size === 0) continue;
    if (![...x.scope].some((w) => y.scope.has(w)))
      return {
        code: 'NEGATION_MISMATCH',
        detail: `${x.kind} ${[...x.scope].join(' ')} vs ${y.kind} ${[...y.scope].join(' ')}`,
      };
  }
  const pa = polarities(a);
  const pb = polarities(b);
  for (const [axis, sa] of pa) {
    const sb = pb.get(axis);
    if (!sb) continue; // only when both messages use the axis
    const same = sa.size === sb.size && [...sa].every((s) => sb.has(s));
    if (!same) {
      const words = (x: Analysis) =>
        x.tokens
          .filter((tk) => OPPOSITES[tk.t]?.[0] === axis)
          .map((tk) => tk.t)
          .join(' ');
      return { code: 'OPPOSITE_MISMATCH', detail: `${words(a)} vs ${words(b)}` };
    }
  }
  return undefined;
};
