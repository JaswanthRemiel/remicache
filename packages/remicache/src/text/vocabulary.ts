// The common-English word list (ESDB/SCOWL, see data/WORDS-LICENSE.txt), loaded on first use so
// importing remicache stays fast.
import { readFileSync } from 'node:fs';

let words: Set<string> | undefined;

export function vocabulary(): Set<string> {
  words ??= new Set(
    readFileSync(new URL('../../data/words.txt', import.meta.url), 'utf8').split('\n'),
  );
  return words;
}

/** True if a and b are at most one edit apart (insert, delete, substitute, or swap neighbours). */
export function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // substitution
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // swap
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** All strings one edit from w that keep its first letter. */
export function edits1(w: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i <= w.length; i++) {
    const head = w.slice(0, i);
    const tail = w.slice(i);
    if (tail.length > 0 && i > 0) out.add(head + tail.slice(1));
    if (tail.length > 1) out.add(head + (tail[1] ?? '') + (tail[0] ?? '') + tail.slice(2));
    for (const c of ALPHABET) {
      if (tail.length > 0 && i > 0) out.add(head + c + tail.slice(1));
      if (i > 0) out.add(head + c + tail);
    }
  }
  out.delete(w);
  return out;
}
