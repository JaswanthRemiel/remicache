import type { Analysis } from '../text/analyze.js';
import {
  AMBIGUOUS_MONTHS,
  DAY_PARTS,
  FREQUENCY_WORDS,
  MONTHS,
  PERIOD_WORDS,
  RELATIVE_DAYS,
  RELATIVE_MODIFIERS,
  SEASONS,
  SMALL_NUMBERS,
  TEMPORAL_MARKERS,
  WEEKDAYS,
} from '../text/lexicons.js';
import { isNumeric, isTimeOrDate } from '../text/numbers.js';
import { compareFeatures, type Guard } from './util.js';

const MONTH_CONTEXT = new Set([
  'in',
  'of',
  'this',
  'next',
  'last',
  'early',
  'mid',
  'late',
  'during',
  'until',
  'since',
  'before',
  'after',
  'from',
  'by',
  'end',
]);

/** Minutes since midnight for "5pm", "5:30 pm", "17:00"; undefined otherwise. */
export function clockMinutes(t: string, next?: string): number | undefined {
  const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?(am|pm)?$/.exec(t);
  if (!m) return undefined;
  const ampm =
    m[3] ??
    (next === 'am' || next === 'a.m' ? 'am' : next === 'pm' || next === 'p.m' ? 'pm' : undefined);
  if (m[2] === undefined && ampm === undefined) return undefined; // a bare number
  let h = Number(m[1]);
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  return h * 60 + Number(m[2] ?? 0);
}

export function temporalOf(a: Analysis): string[] {
  const w = a.tokens.map((tk) => tk.t);
  const out: string[] = [];
  for (const [i, t] of w.entries()) {
    const prev = w[i - 1] ?? '';
    const next = w[i + 1] ?? '';
    const clock = clockMinutes(SMALL_NUMBERS[t] !== undefined ? String(SMALL_NUMBERS[t]) : t, next);
    if (clock !== undefined) {
      out.push(`time:${String(clock)}`);
      continue;
    }
    if (isTimeOrDate(t)) {
      out.push(`date:${t}`);
      continue;
    }
    const day = WEEKDAYS.get(t);
    if (day) {
      out.push(`weekday:${day}`);
      continue;
    }
    const month = MONTHS.get(t);
    if (
      month &&
      (!AMBIGUOUS_MONTHS.has(t) || isNumeric(prev) || isNumeric(next) || MONTH_CONTEXT.has(prev))
    ) {
      out.push(`month:${month}`);
      continue;
    }
    const rel = RELATIVE_DAYS.get(t);
    if (rel) {
      out.push(`day:${rel}`);
      continue;
    }
    const mod = RELATIVE_MODIFIERS.get(t);
    if (mod) {
      // "next week", "last 5 years", "this summer": the modifier applies to a period.
      const j = isNumeric(next) ? i + 2 : i + 1;
      const target = w[j] ?? '';
      const period =
        PERIOD_WORDS.get(target) ??
        WEEKDAYS.get(target) ??
        MONTHS.get(target) ??
        (SEASONS.has(target) ? target : undefined);
      if (period) out.push(`rel:${mod}:${period}`);
      continue;
    }
    if (SEASONS.has(t) && !RELATIVE_MODIFIERS.has(prev)) {
      out.push(`season:${t}`);
      continue;
    }
    const marker = TEMPORAL_MARKERS.get(t);
    if (marker) {
      out.push(`marker:${marker}`);
      continue;
    }
    const freq = FREQUENCY_WORDS.get(t);
    if (freq) {
      out.push(`freq:${freq}`);
      continue;
    }
    const part = DAY_PARTS.get(t);
    if (part && prev !== 'good' && !RELATIVE_MODIFIERS.has(prev)) out.push(`part:${part}`);
  }
  return out;
}

/**
 * Time references must match: "tomorrow" ≠ "today", "before" ≠ "after", "last year" ≠ "next
 * year". Present-time words (now, today, currently) mean the default and are ignored.
 */
export const temporalGuard: Guard = (a, b) =>
  compareFeatures('TEMPORAL_MISMATCH', temporalOf(a), temporalOf(b));
