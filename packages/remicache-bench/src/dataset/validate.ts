import { canonicalJson } from './canonical.js';
import { PairSchema, type Pair } from './schema.js';

export interface ValidationResult {
  pairs: Pair[];
  errors: string[];
  warnings: string[];
}

/** Checks rows from one dataset version: schema, ids, duplicates, split leakage. */
export function validatePairs(
  rows: { split: 'dev' | 'test'; row: unknown }[],
  datasetVersion: string,
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const pairs: Pair[] = [];
  const ids = new Set<string>();
  const contents = new Map<string, string>();
  const seedSplits = new Map<string, Set<string>>();

  rows.forEach(({ split, row }, i) => {
    const parsed = PairSchema.safeParse(row);
    if (!parsed.success) {
      errors.push(
        `row ${String(i)} (${split}): ${parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ')}`,
      );
      return;
    }
    const p = parsed.data;
    pairs.push(p);
    if (p.split !== split) errors.push(`${p.id}: split field "${p.split}" but found in ${split}`);
    if (p.dataset_version !== datasetVersion)
      errors.push(`${p.id}: dataset_version ${p.dataset_version}, expected ${datasetVersion}`);
    if (ids.has(p.id)) errors.push(`${p.id}: duplicate id`);
    ids.add(p.id);

    const a = canonicalJson(p.a);
    const b = canonicalJson(p.b);
    if (a === b) errors.push(`${p.id}: a and b are identical`);
    const key = [a, b].sort().join('\n');
    const dup = contents.get(key);
    if (dup !== undefined) errors.push(`${p.id}: same a/b as ${dup}`);
    contents.set(key, p.id);

    const splits = seedSplits.get(p.seed_id) ?? new Set();
    splits.add(p.split);
    seedSplits.set(p.seed_id, splits);

    if (p.review === 'pending') warnings.push(`${p.id}: freeform pair pending review`);
  });

  for (const [seed, splits] of seedSplits)
    if (splits.size > 1) errors.push(`seed ${seed} appears in both dev and test`);

  return { pairs, errors, warnings };
}

/** Counts per split, origin, category and label, for the datasheet and CLI output. */
export function countPairs(pairs: Pair[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of pairs) {
    const k = `${p.split}\t${p.origin}\t${p.category}\t${p.label}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return new Map([...counts].sort(([x], [y]) => (x < y ? -1 : 1)));
}
