import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATEGORIES, type Pair, validatePairs } from 'remicache-bench';
import { DATASET_VERSION, DATASETS_DIR } from './inputs.js';
import { sha256 } from './rng.js';

const version = process.argv[2] ?? DATASET_VERSION;
const dir = join(DATASETS_DIR, 'build', version);
const errors: string[] = [];
const rows: { split: 'dev' | 'test'; row: unknown }[] = [];
const manifestPath = join(dir, 'manifest.json');
const manifest = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      files?: Record<string, { sha256?: string }>;
    })
  : undefined;
if (!manifest) errors.push(`missing ${manifestPath}`);

for (const split of ['dev', 'test'] as const) {
  const file = join(dir, `${split}.jsonl`);
  if (!existsSync(file)) {
    errors.push(`missing ${file}`);
    continue;
  }
  const text = readFileSync(file, 'utf8');
  if (manifest?.files?.[`${split}.jsonl`]?.sha256 !== sha256(text))
    errors.push(`${split}.jsonl does not match the sha256 in manifest.json`);
  text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .forEach((line, i) => {
      try {
        rows.push({ split, row: JSON.parse(line) });
      } catch {
        errors.push(`${split}.jsonl line ${String(i + 1)}: invalid JSON`);
      }
    });
}

const result = validatePairs(rows, version);
errors.push(...result.errors);

// The frozen audit sample must still point at existing pairs (warning: drafts may be edited after the audit).
const samplePath = join(DATASETS_DIR, 'audit', `${version}-sample.json`);
const sampleMissing = existsSync(samplePath)
  ? (JSON.parse(readFileSync(samplePath, 'utf8')) as { pair_ids: string[] }).pair_ids.filter(
      (id) => !result.pairs.some((p) => p.id === id),
    )
  : [];

// Counts table: category x label, per split, plus templated vs freeform.
const count = (f: (p: Pair) => boolean) => result.pairs.filter(f).length;
const cols = ['dev reuse', 'dev reject', 'test reuse', 'test reject'];
console.log(`Dataset ${version}: ${String(result.pairs.length)} pairs\n`);
console.log(['category'.padEnd(14), ...cols.map((c) => c.padStart(13))].join(''));
for (const c of [...CATEGORIES, 'freeform (all)', 'TOTAL']) {
  const cells = (['dev', 'test'] as const).flatMap((s) =>
    (['reuse', 'reject'] as const).map((l) =>
      count(
        (p) =>
          p.split === s &&
          p.label === l &&
          (c === 'TOTAL' || (c === 'freeform (all)' ? p.origin === 'freeform' : p.category === c)),
      ),
    ),
  );
  console.log([c.padEnd(14), ...cells.map((n) => String(n).padStart(13))].join(''));
}
if (result.warnings.length > 0)
  console.log(`\nWarning: ${String(result.warnings.length)} freeform pairs are pending review.`);
if (sampleMissing.length > 0)
  console.log(
    `Warning: ${String(sampleMissing.length)} frozen audit-sample ids are not in the dataset.`,
  );
if (errors.length > 0) {
  console.error(`\n${String(errors.length)} errors:\n${errors.join('\n')}`);
  process.exit(1);
}
console.log('\nValid.');
