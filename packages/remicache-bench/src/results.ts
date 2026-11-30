import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LoadedSplit } from './dataset/load.js';
import type { Metrics } from './metrics.js';
import type { CrowdedComposition, PreloadStats } from './crowded.js';
import type { PairOutcome } from './runner.js';

export const RESULT_SCHEMA = 'remicache-bench/result@2';

export interface Protocol {
  warmup_pairs: number;
  repeats: number;
  /** Crowded-cache mode: what was preloaded, from which files, and how each preload went. */
  crowded?: {
    composition: CrowdedComposition;
    sources: Record<string, { file: string; sha256: string }>;
    preload: PreloadStats[];
  };
}

export interface ResultFile {
  schema: typeof RESULT_SCHEMA;
  run_id: string;
  created_at: string;
  system: { name: string; label: string; config: Record<string, unknown> };
  mode: 'isolated' | 'crowded';
  stream: boolean;
  protocol: Protocol;
  dataset: {
    version: string;
    split: 'dev' | 'test';
    file_sha256: string;
    pairs_total: number;
    pairs_run: number;
    subset: string;
    pending_review: number;
  };
  environment: {
    git_commit: string | null;
    git_dirty: boolean | null;
    node: string;
    platform: string;
    arch: string;
    packages: Record<string, string>;
  };
  metrics: Metrics;
  outcomes: PairOutcome[];
}

function git(args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

let cachedEnv: ResultFile['environment'] | undefined;
/** Captured once per process, before any result file is written (which would dirty the tree). */
export function environment(): ResultFile['environment'] {
  cachedEnv ??= captureEnvironment();
  return cachedEnv;
}

function captureEnvironment(): ResultFile['environment'] {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
    dependencies: Record<string, string>;
  };
  const status = git(['status', '--porcelain']);
  return {
    git_commit: git(['rev-parse', 'HEAD']),
    git_dirty: status === null ? null : status !== '',
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    // Dependencies are pinned to exact versions in package.json (frozen lockfile).
    packages: { 'remicache-bench': pkg.version, ...pkg.dependencies },
  };
}

export function buildResult(args: {
  system: { name: string; label: string; config: Record<string, unknown> };
  mode?: ResultFile['mode'];
  stream: boolean;
  protocol: Protocol;
  data: LoadedSplit;
  pairsRun: number;
  subset: string;
  metrics: Metrics;
  outcomes: PairOutcome[];
  now?: Date;
}): ResultFile {
  const created = (args.now ?? new Date()).toISOString();
  const stamp = created.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return {
    schema: RESULT_SCHEMA,
    run_id: `${stamp}-${args.system.label}${args.mode === 'crowded' ? '-crowded' : ''}-${args.data.split}`,
    created_at: created,
    system: args.system,
    mode: args.mode ?? 'isolated',
    stream: args.stream,
    protocol: args.protocol,
    dataset: {
      version: args.data.version,
      split: args.data.split,
      file_sha256: args.data.fileSha256,
      pairs_total: args.data.pairs.length,
      pairs_run: args.pairsRun,
      subset: args.subset,
      pending_review: args.data.pairs.filter((p) => p.review === 'pending').length,
    },
    environment: environment(),
    metrics: args.metrics,
    outcomes: args.outcomes,
  };
}

export function writeResult(dir: string, r: ResultFile): string {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${r.run_id}.json`);
  writeFileSync(file, JSON.stringify(r, null, 2) + '\n');
  return file;
}

export function readResults(dir: string): ResultFile[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as { schema?: unknown })
    .filter((r): r is ResultFile => r.schema === RESULT_SCHEMA);
}
