// Blind audit: shows pair A and B without the label, records reuse/reject/skip answers, and
// with --report computes agreement against the labels the pairs had when they were audited.
//   pnpm dataset:audit [--round N] --draw     draw and freeze the round's sample (refuses to overwrite)
//   pnpm dataset:audit [--round N]            answer pairs (resumes where you left off; q to quit)
//   pnpm dataset:audit [--round N] --report   write the round's report
//   --answers <file>                          use another answers file (the report is written next to it)
// Round 1 is the original 300-pair audit; round 2 is a fresh ~100-pair sample excluding round 1.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { type Pair, PairSchema } from 'remicache-bench';
import {
  type AuditAnswer,
  type AuditRecord,
  computeAgreement,
  formatRequest,
  latestAnswers,
  AUDIT_EXCLUDED_SOURCES,
  AUDIT_SAMPLE_KEY,
  drawAuditSample,
  type FrozenSample,
  renderReport,
} from './audit-lib.js';
import { DATASET_VERSION, DATASETS_DIR } from './inputs.js';
import { BUILD_SEED, sha256 } from './rng.js';

const ROUNDS = {
  1: {
    size: 300,
    key: AUDIT_SAMPLE_KEY,
    name: DATASET_VERSION,
    keys: 'r = reuse, j = reject, s = skip',
  },
  2: {
    size: 100,
    key: 'audit2',
    name: `${DATASET_VERSION}-audit2`,
    keys: '1 = reuse, 2 = reject, s = skip',
  },
} as const;
const roundArg = process.argv.indexOf('--round');
const roundNo = roundArg >= 0 ? Number(process.argv[roundArg + 1]) : 1;
if (roundNo !== 1 && roundNo !== 2) throw new Error('--round must be 1 or 2');
const round = ROUNDS[roundNo];

const auditDir = join(DATASETS_DIR, 'audit');
const answersArg = process.argv.indexOf('--answers');
const answersFile =
  answersArg >= 0
    ? resolve(process.argv[answersArg + 1] ?? '')
    : join(auditDir, `${round.name}.jsonl`);
const sampleFile = join(auditDir, `${round.name}-sample.json`);
// The sampled pairs as drawn, so the report scores answers against the labels that were shown.
const snapshotFile = (name: string) => join(auditDir, `${name}-sample-pairs.json`);

const buildFile = (split: 'dev' | 'test') =>
  join(DATASETS_DIR, 'build', DATASET_VERSION, `${split}.jsonl`);
const pairs: Pair[] = (['dev', 'test'] as const).flatMap((split) =>
  readFileSync(buildFile(split), 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => PairSchema.parse(JSON.parse(l))),
);
const byId = new Map(pairs.map((p) => [p.id, p]));

function loadRecords(): AuditRecord[] {
  if (!existsSync(answersFile)) return [];
  return readFileSync(answersFile, 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as AuditRecord);
}

function loadSnapshot(name: string): Pair[] | undefined {
  const f = snapshotFile(name);
  if (!existsSync(f)) return undefined;
  return (JSON.parse(readFileSync(f, 'utf8')) as { pairs: unknown[] }).pairs.map((p) =>
    PairSchema.parse(p),
  );
}

if (process.argv.includes('--draw')) {
  if (existsSync(sampleFile)) {
    console.error(
      `${sampleFile} already exists. The sample is frozen; delete the file deliberately to redraw.`,
    );
    process.exit(1);
  }
  const earlier = Object.entries(ROUNDS)
    .filter(([n]) => Number(n) < roundNo)
    .flatMap(([, r]) => {
      const snap = loadSnapshot(r.name);
      if (!snap)
        throw new Error(`missing ${snapshotFile(r.name)}; earlier rounds must be snapshotted`);
      return snap;
    });
  const drawn = drawAuditSample(pairs, round.size, round.key, earlier);
  const frozen: FrozenSample = {
    dataset_version: DATASET_VERSION,
    sample_key: round.key,
    build_seed: BUILD_SEED,
    size: drawn.length,
    stratified_by:
      'category x label (round-robin), then shuffled' +
      (earlier.length > 0
        ? `; excludes the ${String(earlier.length)} pairs of earlier rounds`
        : ''),
    excluded_sources: AUDIT_EXCLUDED_SOURCES,
    drawn_from: Object.fromEntries(
      (['dev', 'test'] as const).map((s) => [
        `${s}.jsonl`,
        sha256(readFileSync(buildFile(s), 'utf8')),
      ]),
    ),
    pair_ids: drawn.map((p) => p.id),
  };
  mkdirSync(auditDir, { recursive: true });
  writeFileSync(sampleFile, JSON.stringify(frozen, null, 2) + '\n');
  writeFileSync(
    snapshotFile(round.name),
    JSON.stringify({ note: 'The sampled pairs exactly as drawn.', pairs: drawn }, null, 2) + '\n',
  );
  console.log(`Froze ${String(drawn.length)} pair ids in ${sampleFile}`);
  process.exit(0);
}

if (!existsSync(sampleFile)) {
  console.error(`No frozen sample at ${sampleFile}. Run with --draw first.`);
  process.exit(1);
}
const frozen = JSON.parse(readFileSync(sampleFile, 'utf8')) as FrozenSample;
const snapshot = loadSnapshot(round.name);
const asAudited = new Map((snapshot ?? pairs).map((p) => [p.id, p]));
const sample = frozen.pair_ids.flatMap((id) => asAudited.get(id) ?? []);
mkdirSync(dirname(answersFile), { recursive: true });

if (process.argv.includes('--report')) {
  const answers = latestAnswers(loadRecords());
  // Sampled pairs that are gone from the current build, or whose audited content (requests, label,
  // category) differs from the snapshot. Review status and split don't change what was judged.
  const audited = (p: Pair) => JSON.stringify([p.a, p.b, p.label, p.category]);
  const changedSince = sample.flatMap((p) => {
    const now = byId.get(p.id);
    if (now && audited(now) === audited(p)) return [];
    const relabeled = pairs.find((q) => JSON.stringify([q.a, q.b]) === JSON.stringify([p.a, p.b]));
    return [
      {
        id: p.id,
        now: now ? 'changed' : relabeled ? `relabeled, now \`${relabeled.id}\`` : 'removed',
      },
    ];
  });
  const changedIds = new Set(changedSince.map((c) => c.id));
  const subset = (f: (p: Pair) => boolean) => computeAgreement(sample.filter(f), answers);
  const subsets = [
    ...(changedIds.size > 0
      ? [
          {
            name: 'Without pairs removed or changed since the audit',
            agreement: subset((p) => !changedIds.has(p.id)),
          },
        ]
      : []),
    { name: 'Without params pairs', agreement: subset((p) => p.category !== 'params') },
    ...(changedIds.size > 0
      ? [
          {
            name: 'Without both',
            agreement: subset((p) => !changedIds.has(p.id) && p.category !== 'params'),
          },
        ]
      : []),
  ];
  const report = renderReport(
    `Audit report, dataset ${DATASET_VERSION}, round ${String(roundNo)}`,
    sample.length,
    computeAgreement(sample, answers),
    { keys: round.keys, subsets, changedSince },
  );
  const out = answersFile.replace(/\.jsonl$/, '') + '-report.md';
  writeFileSync(out, report);
  console.log(report);
  console.log(`Wrote ${out}`);
} else {
  const missing = frozen.pair_ids.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    console.error(
      `${String(missing.length)} sampled pairs are no longer in the dataset (it changed after the draw):\n${missing.join('\n')}`,
    );
    process.exit(1);
  }
  const done = latestAnswers(loadRecords());
  const todo = sample.filter((p) => !done.has(p.id));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lines = rl[Symbol.asyncIterator](); // unlike rl.question, keeps piped lines and ends on EOF
  console.log(
    `Blind audit, round ${String(roundNo)}: ${String(sample.length)} pairs; ${String(sample.length - todo.length)} already answered.\n` +
      'For each pair: a cache holds the answer to A. Is that answer correct for B?\n' +
      '  1 = reuse (same answer is correct)   2 = reject (needs a new answer)   s = skip (unsure)   q = quit\n',
  );
  const keys: Record<string, AuditAnswer> = { '1': 'reuse', '2': 'reject', s: 'skip' };
  let n = sample.length - todo.length;
  outer: for (const p of todo) {
    n++;
    console.log(
      `\n—— Pair ${String(n)} of ${String(sample.length)} ——\nA (cached):\n${formatRequest(p.a)}\nB (new):\n${formatRequest(p.b)}`,
    );
    for (;;) {
      process.stdout.write('[1 reuse / 2 reject / s / q] ');
      const next = await lines.next();
      const key = next.done ? 'q' : next.value.trim().toLowerCase();
      if (key === 'q') break outer;
      const answer = keys[key];
      if (answer) {
        appendFileSync(answersFile, JSON.stringify({ pair_id: p.id, answer }) + '\n');
        break;
      }
    }
  }
  rl.close();
  console.log(`\nAnswers saved to ${answersFile}. Run with --report for agreement.`);
}
