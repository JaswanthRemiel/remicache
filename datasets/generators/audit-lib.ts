import type { Pair, RequestShape } from 'remicache-bench';
import { rngFor, shuffle } from './rng.js';

export type AuditAnswer = 'reuse' | 'reject' | 'skip';
export interface AuditRecord {
  pair_id: string;
  answer: AuditAnswer;
}

/**
 * Deterministic sample stratified by category x label: strata are drawn round-robin so small
 * strata are fully represented, then the order is shuffled so neighbours don't reveal a stratum.
 */
export function sampleForAudit(pairs: Pair[], n: number, key = 'audit'): Pair[] {
  const strata = new Map<string, Pair[]>();
  for (const p of [...pairs].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    const k = `${p.category}/${p.label}`;
    strata.set(k, [...(strata.get(k) ?? []), p]);
  }
  const queues = [...strata.keys()]
    .sort()
    .map((k) => shuffle(strata.get(k) ?? [], rngFor(`${key}:${k}`)));
  const picked: Pair[] = [];
  while (picked.length < n && queues.some((q) => q.length > 0))
    for (const q of queues) {
      const p = q.shift();
      if (p && picked.length < n) picked.push(p);
    }
  return shuffle(picked, rngFor(`${key}:order`));
}

export const AUDIT_SAMPLE_KEY = 'audit';
/** Maintainer-written pairs are excluded: the audit checks labels written by someone else. */
export const AUDIT_EXCLUDED_SOURCES: readonly Pair['source'][] = ['handwritten'];

/**
 * The audit pool: pairs whose labels need checking. Pairs added to excluded sources never change
 * it. `exclude` removes pairs already audited in earlier rounds (matched by id or by content, so
 * a relabeled pair isn't audited twice).
 */
export function drawAuditSample(
  pairs: Pair[],
  n: number,
  key = AUDIT_SAMPLE_KEY,
  exclude: Pair[] = [],
): Pair[] {
  const seen = new Set(exclude.flatMap((p) => [p.id, contentKey(p)]));
  return sampleForAudit(
    pairs.filter(
      (p) =>
        !AUDIT_EXCLUDED_SOURCES.includes(p.source) && !seen.has(p.id) && !seen.has(contentKey(p)),
    ),
    n,
    key,
  );
}

const contentKey = (p: Pair) => JSON.stringify([p.a, p.b]);

export interface FrozenSample {
  dataset_version: string;
  sample_key: string;
  build_seed: string;
  size: number;
  stratified_by: string;
  excluded_sources: readonly string[];
  drawn_from: Record<string, string>; // build file -> sha256 at draw time
  pair_ids: string[]; // in presentation order
}

/** Last answer per pair wins, so re-answering a pair corrects it. */
export function latestAnswers(records: AuditRecord[]): Map<string, AuditAnswer> {
  return new Map(records.map((r) => [r.pair_id, r.answer]));
}

/** Wilson score interval for k successes out of n, at 95%. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.96;
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

export interface Agreement {
  answered: number; // reuse/reject answers (skips excluded)
  agreed: number;
  skipped: number;
  unknownIds: string[]; // answers for pairs no longer in the dataset
  groups: Map<string, { answered: number; agreed: number; skipped: number }>;
  disagreements: { pair: Pair; answer: AuditAnswer }[];
}

export function computeAgreement(pairs: Pair[], answers: Map<string, AuditAnswer>): Agreement {
  const byId = new Map(pairs.map((p) => [p.id, p]));
  const a: Agreement = {
    answered: 0,
    agreed: 0,
    skipped: 0,
    unknownIds: [],
    groups: new Map(),
    disagreements: [],
  };
  for (const [id, answer] of [...answers].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const pair = byId.get(id);
    if (!pair) {
      a.unknownIds.push(id);
      continue;
    }
    const keys = [`category: ${pair.category}`, `label: ${pair.label}`, `origin: ${pair.origin}`];
    for (const k of keys) {
      const g = a.groups.get(k) ?? { answered: 0, agreed: 0, skipped: 0 };
      if (answer === 'skip') g.skipped++;
      else {
        g.answered++;
        if (answer === pair.label) g.agreed++;
      }
      a.groups.set(k, g);
    }
    if (answer === 'skip') a.skipped++;
    else {
      a.answered++;
      if (answer === pair.label) a.agreed++;
      else a.disagreements.push({ pair, answer });
    }
  }
  return a;
}

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

const rateLine = (name: string, a: Agreement) => {
  const [lo, hi] = wilson(a.agreed, a.answered);
  return a.answered > 0
    ? `- ${name}: ${String(a.agreed)}/${String(a.answered)} = ${pct(a.agreed / a.answered)} (95% Wilson CI ${pct(lo)}–${pct(hi)})`
    : `- ${name}: no answers`;
};

export function renderReport(
  title: string,
  sampleSize: number,
  a: Agreement,
  opts: {
    keys?: string;
    /** Agreement on subsets, e.g. without pairs changed since the audit. */
    subsets?: { name: string; agreement: Agreement }[];
    /** Sampled pairs removed or changed in the dataset since they were audited. */
    changedSince?: { id: string; now: string }[];
  } = {},
): string {
  const lines = [
    `# ${title}`,
    '',
    'Generated by `pnpm dataset:audit --report` from the blind audit answers. Do not edit by hand.',
    'Agreement is computed against the labels as they were when the pairs were audited.',
    '',
    `- Sample size: ${String(sampleSize)} pairs (stratified by category x label)`,
    ...(opts.keys ? [`- Answer keys: ${opts.keys}`] : []),
    `- Answered reuse/reject: ${String(a.answered)}; skipped as unsure: ${String(a.skipped)}`,
    rateLine('Agreement with generated labels', a),
    ...(opts.subsets ?? []).map((x) => rateLine(x.name, x.agreement)),
    ...(a.unknownIds.length > 0
      ? [`- Answers for pairs no longer in the dataset: ${String(a.unknownIds.length)}`]
      : []),
    '',
    '| group | answered | agreed | agreement | skipped |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...[...a.groups.keys()].sort().map((k) => {
      const g = a.groups.get(k) ?? { answered: 0, agreed: 0, skipped: 0 };
      const rate = g.answered > 0 ? pct(g.agreed / g.answered) : '–';
      return `| ${k} | ${String(g.answered)} | ${String(g.agreed)} | ${rate} | ${String(g.skipped)} |`;
    }),
    '',
    'Per-group rates are on small samples and are for finding label problems, not for claims.',
    '',
    ...(opts.changedSince && opts.changedSince.length > 0
      ? [
          '## Audited pairs removed or changed since the audit',
          '',
          ...opts.changedSince.map((c) => `- \`${c.id}\`: ${c.now}`),
          '',
        ]
      : []),
    '## Disagreements',
    '',
    ...(a.disagreements.length === 0
      ? ['None.']
      : a.disagreements.map(
          ({ pair, answer }) =>
            `- \`${pair.id}\` (${pair.origin}, label ${pair.label}, auditor ${answer}): ` +
            `A: ${JSON.stringify(lastUser(pair.a))} / B: ${JSON.stringify(lastUser(pair.b))}` +
            describeDiff(pair.a, pair.b)
              .map((d) => `\n  - ${d}`)
              .join(''),
        )),
    '',
  ];
  return lines.join('\n');
}

const lastUser = (r: RequestShape) => r.messages.at(-1)?.content ?? '';

/** What differs between A and B besides the final message (system, model, params, tools, history). */
export function describeDiff(a: RequestShape, b: RequestShape): string[] {
  const out: string[] = [];
  const show = (v: unknown) => (v === undefined ? '(none)' : JSON.stringify(v));
  for (const k of ['system', 'model', 'params', 'tools'] as const)
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k]))
      out.push(`${k}: A ${show(a[k])} / B ${show(b[k])}`);
  const hist = (r: RequestShape) =>
    r.messages
      .slice(0, -1)
      .map((m) => `${m.role}: ${m.content}`)
      .join(' | ') || '(none)';
  if (hist(a) !== hist(b)) out.push(`earlier conversation: A ${hist(a)} / B ${hist(b)}`);
  return out;
}

/** Plain-text view of a request for the blind audit. Shows every field, for both sides alike. */
export function formatRequest(r: RequestShape): string {
  const out: string[] = [];
  out.push(`  system: ${JSON.stringify(r.system ?? '')}`);
  out.push(`  model: ${r.model ?? '(none)'}   params: ${JSON.stringify(r.params ?? {})}`);
  out.push(`  tools: ${r.tools ? JSON.stringify(r.tools) : '(none)'}`);
  const earlier = r.messages.slice(0, -1);
  if (earlier.length > 0) {
    out.push('  earlier conversation:');
    for (const m of earlier) out.push(`    ${m.role}: ${m.content}`);
  }
  out.push(`  >> ${r.messages.at(-1)?.role ?? 'user'}: ${lastUser(r)}`);
  return out.join('\n');
}
