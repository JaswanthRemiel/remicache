import type { Analysis, Token } from '../text/analyze.js';
import { STOPWORDS } from '../text/lexicons.js';
import { isNumeric } from '../text/numbers.js';
import { comparativeBase } from './comparatives.js';
import { typedValue } from './typed.js';
import { type Guard, stem } from './util.js';

type Kind = 'flow' | 'than';
const MARKERS: Record<string, [Kind, string]> = {
  from: ['flow', 'source'],
  to: ['flow', 'target'],
  into: ['flow', 'target'],
  towards: ['flow', 'target'],
  '->': ['flow', 'target'],
  '→': ['flow', 'target'],
  than: ['than', 'object'],
};
const DEGREE = new Set(['more', 'less', 'most', 'least']);

/** What fills a slot: a name, currency, unit, language or format, else a content word. */
function slot(tk: Token | undefined, numbers: boolean): string | undefined {
  if (!tk || tk.punct) return undefined;
  const typed = typedValue(tk);
  if (typed) return typed;
  if (numbers && isNumeric(tk.t)) return tk.t;
  if (STOPWORDS.has(tk.t) || !/\p{L}/u.test(tk.t)) return undefined;
  return stem(tk.t);
}

/** Role of each slot word per relation, e.g. flow: { usd: source, inr: target }. */
export function rolesOf(a: Analysis): Map<Kind, Map<string, string>> {
  const roles = new Map<Kind, Map<string, string>>();
  const tks = a.tokens;
  const set = (kind: Kind, v: string, role: string) => {
    const m = roles.get(kind) ?? new Map<string, string>();
    roles.set(kind, m);
    if (!m.has(v)) m.set(v, role);
  };
  for (const [i, tk] of tks.entries()) {
    const marker = MARKERS[tk.t];
    if (!marker) continue;
    const [kind, role] = marker;
    roles.set(kind, roles.get(kind) ?? new Map<string, string>());
    // Forward: the first slot word after the marker, skipping stopwords ("to my savings account").
    for (let j = i + 1; j < tks.length; j++) {
      const n = tks[j];
      if (!n || n.punct) break;
      const v = slot(n, kind === 'flow');
      if (v) {
        set(kind, v, role);
        break;
      }
    }
    if (role === 'target') {
      // "usd to inr", "a list to a tuple": the slot word before "to" is the source (numbers aside).
      for (let j = i - 1; j >= 0; j--) {
        const p = tks[j];
        if (!p || p.punct || MARKERS[p.t]) break;
        if (isNumeric(p.t) || STOPWORDS.has(p.t)) continue;
        const v = slot(p, false);
        if (v) set(kind, v, 'source');
        break;
      }
    }
    if (kind === 'than') {
      // "is X faster than Y": skip the comparative, then the subject.
      for (let j = i - 1; j >= 0; j--) {
        const p = tks[j];
        if (!p || p.punct) break;
        if (DEGREE.has(p.t) || comparativeBase(p.t) || STOPWORDS.has(p.t) || isNumeric(p.t))
          continue;
        if (DEGREE.has(tks[j - 1]?.t ?? '')) {
          j--; // "more expensive"
          continue;
        }
        const v = slot(p, false);
        if (v) set(kind, v, 'subject');
        break;
      }
    }
  }
  return roles;
}

/**
 * Order must match where it carries meaning: "usd to inr" ≠ "inr to usd", "from savings to
 * current" ≠ "from current to savings", "X faster than Y" ≠ "Y faster than X". Only words both
 * messages mark are compared, so rephrasing without from/to never fires.
 */
export const directionGuard: Guard = (a, b) => {
  const ra = rolesOf(a);
  const rb = rolesOf(b);
  for (const [kind, ma] of ra) {
    const mb = rb.get(kind);
    if (!mb) continue;
    for (const [v, x] of ma) {
      const y = mb.get(v);
      if (y !== undefined && x !== y)
        return { code: 'DIRECTION_MISMATCH', detail: `${v} ${x} vs ${v} ${y}` };
    }
  }
  return undefined;
};
