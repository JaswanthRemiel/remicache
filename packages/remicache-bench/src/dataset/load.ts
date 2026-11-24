import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pair } from './schema.js';
import { validatePairs } from './validate.js';

export interface LoadedSplit {
  version: string;
  split: 'dev' | 'test';
  fileSha256: string;
  pairs: Pair[];
}

/** Loads one split of a built dataset, checking the manifest hash and the validator. */
export function loadSplit(dir: string, split: 'dev' | 'test'): LoadedSplit {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as {
    dataset_version: string;
    files: Record<string, { sha256: string }>;
  };
  const text = readFileSync(join(dir, `${split}.jsonl`), 'utf8');
  const fileSha256 = createHash('sha256').update(text).digest('hex');
  if (manifest.files[`${split}.jsonl`]?.sha256 !== fileSha256)
    throw new Error(`${split}.jsonl does not match manifest.json; rebuild the dataset`);
  const rows = text
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => ({ split, row: JSON.parse(l) as unknown }));
  const { pairs, errors } = validatePairs(rows, manifest.dataset_version);
  if (errors.length > 0) throw new Error(`invalid dataset:\n${errors.slice(0, 10).join('\n')}`);
  return { version: manifest.dataset_version, split, fileSha256, pairs };
}
