// Turns a final user message into normalized tokens shared by every guard: lowercase, contractions
// and chat shorthand expanded, known multi-word phrases merged into one token, and (optionally)
// 1-edit misspellings of unknown words corrected.
import {
  CURRENCIES,
  FREQUENCY_WORDS,
  LENGTHS,
  MONTHS,
  NAMES,
  NATURAL_LANGUAGES,
  NEGATION_EXCEPTION_PHRASES,
  NEGATORS,
  NOT_COMPARATIVES,
  ORDINAL_WORDS,
  OUTPUT_FORMATS,
  PERIOD_WORDS,
  PRESENT_PHRASES,
  PRESENT_WORDS,
  PROGRAMMING_LANGUAGES,
  QUANTIFIERS,
  RELATIVE_DAYS,
  RELATIVE_MODIFIERS,
  SCALE_WORDS,
  SCALES,
  SEASONS,
  SHORTHAND,
  SMALL_NUMBERS,
  STOPWORDS,
  TEMPORAL_MARKERS,
  TIME_UNITS,
  TONES,
  UNITS,
  WEEKDAYS,
  IRREGULAR_COMPARATIVES,
} from './lexicons.js';
import { edits1, vocabulary } from './vocabulary.js';

export interface Token {
  /** Normalized text: lowercase, expanded, maybe a merged phrase ("new york") or corrected. */
  t: string;
  /** Capitalized in the original, not at a sentence start (and the message isn't mostly caps). */
  cap: boolean;
  /** The original spelling (before lowercasing and typo correction). */
  orig: string;
  /** Punctuation or a sentence break. */
  punct: boolean;
}

export interface Analysis {
  tokens: Token[];
  /** Normalized contents of quoted or backticked spans. */
  quotes: string[];
}

const NUMBER_WORDS = new Set([
  ...Object.keys(SMALL_NUMBERS),
  ...Object.keys(ORDINAL_WORDS),
  ...Object.keys(SCALE_WORDS),
]);

const LEXICON_MAPS = [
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
  NAMES,
];

/** Every word the lexicons know, single words only (excluding number words: never corrected). */
export const KNOWN_WORDS = new Set<string>(
  [
    ...LEXICON_MAPS.flatMap((m) => [...m.keys()]),
    ...STOPWORDS,
    ...SEASONS,
    ...PRESENT_WORDS,
    ...NOT_COMPARATIVES,
    ...Object.keys(SCALES),
    ...Object.keys(IRREGULAR_COMPARATIVES),
  ].filter((w) => !w.includes(' ') && !NUMBER_WORDS.has(w)),
);

const PHRASES = new Set<string>([
  ...LEXICON_MAPS.flatMap((m) => [...m.keys()]).filter((k) => k.includes(' ')),
  ...NEGATION_EXCEPTION_PHRASES,
  ...PRESENT_PHRASES,
]);
const MAX_PHRASE = Math.max(...[...PHRASES].map((p) => p.split(' ').length));

const TOKEN_RE =
  /[cC]\+\+|[cCfF]#|\.[nN][eE][tT]|w\/(?![\p{L}\p{N}])|°[cfCF](?![\p{L}])|[$€£₹¥¢]|\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|[\p{L}\p{N}]+(?:['.\-_/+:][\p{L}\p{N}]+)*|->|→|[.!?;\n]|[^\s]/gu;
const QUOTE_RE =
  /"([^"\n]{1,200})"|“([^”\n]{1,200})”|`([^`\n]{1,200})`|(?<![\p{L}\p{N}])'([^'\n]{1,200})'(?![\p{L}\p{N}])/gu;
const SENTENCE_BREAK = /^[.!?;\n]$/;
const WORDLIKE = /[\p{L}\p{N}]/u;

const IS_WORDS = new Set([
  'it',
  'that',
  'what',
  'there',
  'here',
  'who',
  'where',
  'how',
  'he',
  'she',
]);

/** Expands one lowercase token into one or more normalized words. */
function expand(w: string): string[] {
  const s = SHORTHAND[w];
  if (s !== undefined) return s === '' ? [] : s.split(' ');
  const m = /^(.+?)'(t|s|re|ve|ll|d|m)$/.exec(w);
  if (m) {
    const [, base = '', suf] = m;
    if (suf === 't') {
      if (base === 'can' || base === 'ca') return ['can', 'not'];
      if (base === 'won' || base === 'wo') return ['will', 'not'];
      if (base === 'shan' || base === 'sha') return ['shall', 'not'];
      if (base === 'ain' || base === 'ai') return ['is', 'not'];
      return base.endsWith('n') ? [base.slice(0, -1), 'not'] : [base, 'not'];
    }
    if (suf === 's')
      return base === 'let' ? ['let', 'us'] : IS_WORDS.has(base) ? [base, 'is'] : [base];
    const full = { re: 'are', ve: 'have', ll: 'will', d: 'would', m: 'am' }[suf ?? ''] ?? '';
    return [base, full];
  }
  if (w === 'cannot') return ['can', 'not'];
  return [w];
}

export function normalizeQuote(q: string): string {
  return q.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function analyze(text: string, opts: { typoTolerance: boolean }): Analysis {
  const src = text.normalize('NFKC').replace(/[‘’ʼ]/g, "'");
  const quotes = [...src.matchAll(QUOTE_RE)].map((m) =>
    normalizeQuote(m[1] ?? m[2] ?? m[3] ?? m[4] ?? ''),
  );
  const raw = src.match(TOKEN_RE) ?? [];

  // Capitalization only signals a name if most words aren't capitalized.
  let capWords = 0;
  let midWords = 0;
  let atStart = true;
  const starts: boolean[] = [];
  for (const r of raw) {
    starts.push(atStart);
    if (SENTENCE_BREAK.test(r)) atStart = true;
    else if (WORDLIKE.test(r)) {
      if (!atStart && /^\p{L}/u.test(r)) {
        midWords++;
        if (/^\p{Lu}/u.test(r)) capWords++;
      }
      atStart = false;
    }
  }
  const capsMeaningful = midWords === 0 || capWords / midWords <= 0.5;

  let tokens: Token[] = [];
  for (const [i, r] of raw.entries()) {
    const punct = !WORDLIKE.test(r) && !/^[$€£₹¥¢%+]$|^°[cf]$|^c\+\+$|^[cf]#$|^->$|^→$/i.test(r);
    const cap = capsMeaningful && !starts[i] && /^\p{Lu}/u.test(r) && r !== 'I';
    if (punct) {
      tokens.push({ t: r, cap: false, orig: r, punct: true });
      continue;
    }
    const lower = r.toLowerCase();
    // "5+" means "5 or more"; "no." before a number means "number", not a negation.
    if (lower === '+' && tokens.at(-1) && /^\d/.test(tokens.at(-1)?.t ?? '')) {
      tokens.push({ t: 'or more', cap: false, orig: r, punct: false });
      continue;
    }
    if (lower === 'no' && raw[i + 1] === '.' && /^\d/.test(raw[i + 2] ?? '')) {
      tokens.push({ t: 'number', cap: false, orig: r, punct: false });
      continue;
    }
    // Hyphenated words split ("3-day", "worst-case", "non-inverter") unless the lexicons know the
    // whole ("step-by-step", "e-mail"); digit ranges ("5-10") and dates stay whole.
    const pieces =
      lower.includes('-') && /\p{L}/u.test(lower) && !KNOWN_WORDS.has(lower)
        ? lower.split('-').filter(Boolean)
        : [lower];
    const parts = pieces.flatMap((p) => (/^\d/.test(p) ? [p] : expand(p)));
    for (const [j, p] of parts.entries())
      tokens.push({ t: p, cap: cap && j === 0, orig: j === 0 ? r : p, punct: false });
  }
  // "no." handled above: drop the dot that followed it.
  tokens = tokens.filter(
    (tk, i) =>
      !(
        tk.t === '.' &&
        tokens[i - 1]?.t === 'number' &&
        tokens[i - 1]?.orig.toLowerCase() === 'no'
      ),
  );

  // Merge known phrases, longest first.
  const merged: Token[] = [];
  for (let i = 0; i < tokens.length;) {
    let took = 1;
    for (let n = Math.min(MAX_PHRASE, tokens.length - i); n >= 2; n--) {
      const span = tokens.slice(i, i + n);
      if (span.some((tk) => tk.punct)) continue;
      const phrase = span.map((tk) => tk.t).join(' ');
      if (PHRASES.has(phrase)) {
        merged.push({
          t: phrase,
          cap: span.some((tk) => tk.cap),
          orig: span.map((tk) => tk.orig).join(' '),
          punct: false,
        });
        took = n;
        break;
      }
    }
    if (took === 1) {
      const tk = tokens[i];
      if (tk) merged.push(tk);
    }
    i += took;
  }

  if (opts.typoTolerance) for (const tk of merged) tk.t = correct(tk.t);
  return { tokens: merged, quotes };
}

/** True for words in the word list, the lexicons, or number words. */
export function isKnown(w: string): boolean {
  return KNOWN_WORDS.has(w) || NUMBER_WORDS.has(w) || vocabulary().has(w);
}

/**
 * Corrects an unknown word of 5+ letters to the single known word one edit away with the same
 * first letter. Never corrects into or from number words; ambiguous candidates are left alone.
 */
export function correct(w: string): string {
  if (w.length < 5 || !/^[a-z]+$/.test(w) || isKnown(w)) return w;
  const vocab = vocabulary();
  let found: string | undefined;
  for (const c of edits1(w)) {
    if (c[0] !== w[0] || NUMBER_WORDS.has(c)) continue;
    if (!KNOWN_WORDS.has(c) && !vocab.has(c)) continue;
    if (found !== undefined) return w;
    found = c;
  }
  return found ?? w;
}

export { NUMBER_WORDS };
