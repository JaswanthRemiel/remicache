import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { countPairs, validatePairs } from 'remicache-bench';
import { allDrafts, buildDataset } from './generate.js';
import { DATASET_VERSION, DATASETS_DIR, loadInputs } from './inputs.js';
import { BUILD_SEED, sha256 } from './rng.js';
import { embedTexts, NEAR_DUP, pairText } from './near-dup.js';

const outDir = join(DATASETS_DIR, 'build', DATASET_VERSION);
const inputs = loadInputs();
const vectors = await embedTexts(allDrafts(inputs).flatMap((d) => [pairText(d.a), pairText(d.b)]));
const { pairs, dropped, inherited } = buildDataset(inputs, DATASET_VERSION, vectors);

const result = validatePairs(
  pairs.map((p) => ({ split: p.split, row: p })),
  DATASET_VERSION,
);
if (result.errors.length > 0) {
  console.error(result.errors.join('\n'));
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const files: Record<string, { pairs: number; sha256: string }> = {};
for (const split of ['dev', 'test'] as const) {
  const rows = pairs.filter((p) => p.split === split);
  const text = rows.map((p) => JSON.stringify(p)).join('\n') + '\n';
  writeFileSync(join(outDir, `${split}.jsonl`), text);
  files[`${split}.jsonl`] = { pairs: rows.length, sha256: sha256(text) };
}
const manifest = {
  dataset_version: DATASET_VERSION,
  build_seed: BUILD_SEED,
  near_duplicates: {
    model: NEAR_DUP.model,
    threshold: NEAR_DUP.threshold,
    inherited_splits: Object.fromEntries(
      [...inherited]
        .sort(([x], [y]) => (x < y ? -1 : 1))
        .map(([seed, i]) => [seed, { ...i, similarity: Number(i.similarity.toFixed(4)) }]),
    ),
  },
  files,
};
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

console.log(
  `Wrote ${String(pairs.length)} pairs to ${outDir} (${String(dropped)} duplicates dropped)`,
);
for (const [f, info] of Object.entries(files)) console.log(`  ${f}: ${String(info.pairs)} pairs`);
console.log(`  ${String(countPairs(pairs).size)} split/origin/category/label groups`);
if (result.warnings.length > 0)
  console.log(`  ${String(result.warnings.length)} pairs pending review`);
for (const [seed, i] of inherited)
  console.log(
    `  ${seed} inherits ${i.split} from ${i.from} (pair similarity ${i.similarity.toFixed(3)})`,
  );
