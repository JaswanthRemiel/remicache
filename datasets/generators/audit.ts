// Blind audit: shows pair A and B without the label, records reuse/reject/skip answers, and
// with --report computes agreement against the generated labels.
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
  renderReport,
  sampleForAudit,
} from './audit-lib.js';
import { DATASET_VERSION, DATASETS_DIR } from './inputs.js';

const SAMPLE_SIZE = 300;
const auditDir = join(DATASETS_DIR, 'audit');
const answersArg = process.argv.indexOf('--answers');
const answersFile =
  answersArg >= 0
    ? resolve(process.argv[answersArg + 1] ?? '')
    : join(auditDir, `${DATASET_VERSION}.jsonl`);

function loadPairs(): Pair[] {
  return (['dev', 'test'] as const).flatMap((split) =>
    readFileSync(join(DATASETS_DIR, 'build', DATASET_VERSION, `${split}.jsonl`), 'utf8')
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

const pairs = loadPairs();
const sample = sampleForAudit(pairs, SAMPLE_SIZE);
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
