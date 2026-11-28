import type { Analysis } from '../text/analyze.js';
import type { Reason } from '../types.js';

export interface GuardOptions {
  typoTolerance: boolean;
}

/** Compares the incoming (a) and cached (b) final user messages. */
export type Guard = (a: Analysis, b: Analysis, opts: GuardOptions) => Reason | undefined;

/** Elements of a not matched in b and vice versa, treating both as multisets. */
export function multisetDiff(a: string[], b: string[]): { onlyA: string[]; onlyB: string[] } {
  const rest = [...b];
  const onlyA: string[] = [];
  for (const x of a) {
    const i = rest.indexOf(x);
    if (i >= 0) rest.splice(i, 1);
    else onlyA.push(x);
  }
  return { onlyA, onlyB: rest };
}

/** A mismatch reason if the feature multisets differ. Detail is "incoming vs cached", e.g. "5 vs 50". */
export function compareFeatures(
  code: string,
  a: string[],
  b: string[],
  show: (x: string) => string = (x) => x,
): Reason | undefined {
  const { onlyA, onlyB } = multisetDiff(a, b);
  if (onlyA.length === 0 && onlyB.length === 0) return undefined;
  const side = (xs: string[]) => (xs.length ? xs.map(show).join(', ') : '(none)');
  return { code, detail: `${side(onlyA)} vs ${side(onlyB)}` };
}

/** Crude suffix stripping so "loops" ≈ "loop" and "using" ≈ "use" when comparing scopes. */
export function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
