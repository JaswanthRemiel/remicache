// Blind audit: shows pair A and B without the label, records reuse/reject/skip answers, and
// with --report computes agreement against the generated labels.
//   pnpm dataset:audit --draw     draw and freeze the sample (once; refuses to overwrite)
//   pnpm dataset:audit            answer pairs (resumes where you left off; q to quit)
//   pnpm dataset:audit --report   write datasets/audit/<version>-report.md
//   --answers <file>              use another answers file (the report is written next to it)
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

const SAMPLE_SIZE = 300;
const auditDir = join(DATASETS_DIR, 'audit');
const answersArg = process.argv.indexOf('--answers');
const answersFile =
  answersArg >= 0
    ? resolve(process.argv[answersArg + 1] ?? '')
    : join(auditDir, `${DATASET_VERSION}.jsonl`);

function loadPairs(): Pair[] {
  return (['dev', 'test'] as const).flatMap((split) =>
    readFileSync(buildFile(split), 'utf8')
      .split('\n')
      .filter((l) => l.trim() !== '')
      .map((l) => PairSchema.parse(JSON.parse(l))),
  );
}

function loadRecords(): AuditRecord[] {
  if (!existsSync(answersFile)) return [];
  return readFileSync(answersFile, 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as AuditRecord);
}

const buildFile = (split: 'dev' | 'test') =>
  join(DATASETS_DIR, 'build', DATASET_VERSION, `${split}.jsonl`);
const sampleFile = join(auditDir, `${DATASET_VERSION}-sample.json`);
const pairs = loadPairs();

if (process.argv.includes('--draw')) {
  if (existsSync(sampleFile)) {
    console.error(
      `${sampleFile} already exists. The sample is frozen; delete the file deliberately to redraw.`,
    );
    process.exit(1);
  }
  const drawn = drawAuditSample(pairs, SAMPLE_SIZE);
  const frozen: FrozenSample = {
    dataset_version: DATASET_VERSION,
    sample_key: AUDIT_SAMPLE_KEY,
    build_seed: BUILD_SEED,
    size: drawn.length,
    stratified_by: 'category x label (round-robin), then shuffled',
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
  console.log(`Froze ${String(drawn.length)} pair ids in ${sampleFile}`);
  process.exit(0);
}

if (!existsSync(sampleFile)) {
  console.error(`No frozen sample at ${sampleFile}. Run with --draw first.`);
  process.exit(1);
}
const frozen = JSON.parse(readFileSync(sampleFile, 'utf8')) as FrozenSample;
const byId = new Map(pairs.map((p) => [p.id, p]));
const missing = frozen.pair_ids.filter((id) => !byId.has(id));
if (missing.length > 0 && !process.argv.includes('--report')) {
  console.error(
    `${String(missing.length)} sampled pairs are no longer in the dataset (it changed after the draw):\n${missing.join('\n')}`,
  );
  process.exit(1);
}
const sample = frozen.pair_ids.flatMap((id) => byId.get(id) ?? []);
mkdirSync(dirname(answersFile), { recursive: true });

if (process.argv.includes('--report')) {
  const report = renderReport(
    DATASET_VERSION,
    sample.length,
    computeAgreement(pairs, latestAnswers(loadRecords())),
  );
  const out = answersFile.replace(/\.jsonl$/, '') + '-report.md';
  writeFileSync(out, report);
  console.log(report);
  console.log(`Wrote ${out}`);
} else {
  const done = latestAnswers(loadRecords());
  const todo = sample.filter((p) => !done.has(p.id));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lines = rl[Symbol.asyncIterator](); // unlike rl.question, keeps piped lines and ends on EOF
  console.log(
    `Blind audit of ${String(sample.length)} pairs; ${String(sample.length - todo.length)} already answered.\n` +
      'For each pair: a cache holds the answer to A. Is that answer correct for B?\n' +
      '  r = reuse (same answer is correct)   j = reject   s = skip (unsure)   q = quit\n',
  );
  const keys: Record<string, AuditAnswer> = { r: 'reuse', j: 'reject', s: 'skip' };
  let n = sample.length - todo.length;
  outer: for (const p of todo) {
    n++;
    console.log(
      `\n—— Pair ${String(n)} of ${String(sample.length)} ——\nA (cached):\n${formatRequest(p.a)}\nB (new):\n${formatRequest(p.b)}`,
    );
    for (;;) {
      process.stdout.write('[r/j/s/q] ');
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
