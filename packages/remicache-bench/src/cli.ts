#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  type Bands,
  createChecker,
  GUARD_NAMES,
  type CheckerOptions,
  type Preset,
  PRESET_NAMES,
  PRESETS,
  type Verifier,
} from 'remicache';
import {
  createCrossEncoderVerifier,
  DEFAULT_MODEL,
  type FileKey,
  MODELS,
  type ModelKey,
  type ModelSpec,
} from 'remicache-verifier';
import {
  falseHitAtTrueHit,
  hardware,
  rocAuc,
  scorePairs,
  type ScoredPair,
  type VerifierScoresFile,
} from './verifier-eval.js';
import { loadSplit } from './dataset/load.js';
import { createTransformersEmbedder } from './embedder.js';
import { computeMetrics } from './metrics.js';
import { startMockUpstream } from './mock-upstream.js';
import {
  candidatesOf,
  categoryBarsSvg,
  curveSvg,
  isAblation,
  latestRuns,
  renderMarkdown,
} from './report.js';
import { composeCache, readDistractors, runCrowded } from './crowded.js';
import { buildResult, environment, type Protocol, readResults, writeResult } from './results.js';
import { type PairOutcome, runIsolated } from './runner.js';
import { startEmbeddingServer } from './embedding-server.js';
import { startGptcache } from './systems/gptcache.js';
import { startLitellm } from './systems/litellm.js';
import { startOmniroute } from './systems/omniroute.js';
import { createReferenceCache } from './systems/reference.js';
import type { SystemUnderTest } from './systems/types.js';

const USAGE = `remicache-bench <command> [options]

Commands:
  run            Run systems on a dataset split and write results/<run>.json
    --split dev|test        (default dev; test also needs --final)
    --final                 confirm a final evaluation run on test (log it in docs/DECISIONS.md)
    --systems reference,reference+remicache,gptcache,litellm,omniroute   comma-separated (default reference)
    --thresholds 0.85,...   override every system's default threshold sweep (0 = every nearest entry is a candidate;
                            "default" = the shipped config, e.g. OmniRoute with its vector cache off)
    --verifier MODEL        reference+remicache with a verifier (a model key, or "default")
    --preset P              strict | balanced | lenient (default balanced, with --verifier)
    --verifier-mode M       gray | all (overrides the preset)
    --bands LOW,HIGH        similarity bands, "-" for none, e.g. -,0.95 (overrides the preset)
    --checker-disable LIST  reference+remicache ablation: turn off any of ${['policy', 'context', 'typos', ...GUARD_NAMES].join(', ')}
    --adapters DIR          Python adapter dir with venvs (default adapters)
    --external DIR          separately installed apps, e.g. external/omniroute (default external)
    --qdrant URL            Qdrant for LiteLLM's semantic cache (default http://127.0.0.1:6333)
    --mode isolated|crowded isolated: one pair per empty cache (default). crowded: crowded-cache mode,
                            one cache preloaded with every A side plus distractors, then every B
    --cache-size N          crowded: total preloaded entries (default 5000)
    --hard DIR              crowded: hard distractors (default datasets/crowded/v0.1)
    --easy FILE             crowded: easy distractors, built locally by dataset:crowded easy
                            (default datasets/raw/downloads/crowded/easy.jsonl)
    --candidates N          reference+remicache: check up to N nearest entries (default 1)
    --stream                send streaming requests
    --limit N               run an evenly spaced subset of N pairs (smoke tests)
    --dataset DIR           built dataset dir (default datasets/build/v0.1)
    --out DIR               results dir (default results)
    --model-cache DIR       embedding model cache (default .cache/models)
    --warmup N              pairs run and discarded before timing, per system (default 20)
    --repeats N             timed passes over all pairs, for stable latency percentiles (default 3)
  report         Write a Markdown report and SVG charts from result files
    --in DIR                (default results)  --out FILE (default results/report.md,
                            or results/report-crowded.md with --mode crowded)
    --mode isolated|crowded which runs to report (default isolated)
    --split dev|test        only runs on this split (default dev)
    --focus LABEL           run used for the per-category chart (default the 0.85 run, else the first)
  verifier-scores  Score dev pairs with candidate verifier models (M5 model comparison)
    --models KEYS           comma-separated (default all: ${Object.keys(MODELS).join(', ')})
    --file-arch LIST        which ONNX file(s) to score: arm64, x64 (AVX2), x64Vnni (default: this CPU's)
    --threads LIST          ONNX Runtime intra-op threads, e.g. default,1,2 (default: default)
    --dataset DIR  --model-cache DIR  --out DIR (default results/verification)
  verifier-report  Compare scored models and set per-preset thresholds on guard-passed pairs
    --in DIR (default results/verification)  --results DIR (default results)
  mock-upstream  Start the fake OpenAI-compatible server
    --port N                (default 8787)
`;

// Default threshold sweeps. GPTCache's scale is its own (hit when cosine >= 2t - 1), so its sweep
// differs; systems are compared at operating points, not at equal thresholds.
// null = the system's shipped default config (no semantic threshold to sweep).
/** Seeds the crowded-cache preload order and the B order. */
const CROWDED_SEED = 20261201;
/**
 * Repo paths like datasets/build/v0.1, or the copy bundled into the npm package (data/, made by
 * prepack) when the path doesn't exist in the current folder (an install outside a repo clone).
 */
function dataPath(p: string): string {
  if (existsSync(resolve(p)) || !p.startsWith('datasets/')) return resolve(p);
  const bundled = fileURLToPath(new URL(`../data/${p.slice('datasets/'.length)}`, import.meta.url));
  return existsSync(bundled) ? bundled : resolve(p);
}

const DEFAULT_SWEEPS: Record<string, (number | null)[]> = {
  reference: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
  'reference+remicache': [0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
  gptcache: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99],
  omniroute: [null, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
  // LiteLLM has no default threshold (required parameter); its docs use 0.8.
  litellm: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
};

async function startSystem(
  name: string,
  upstreamUrl: string,
  values: {
    'model-cache': string;
    adapters: string;
    external: string;
    qdrant: string;
    'checker-disable'?: string;
    verifier?: string;
    preset?: string;
    'verifier-mode'?: string;
    bands?: string;
    mode: string;
    candidates?: string;
  },
): Promise<{ system: (threshold: number | null) => SystemUnderTest; stop: () => Promise<void> }> {
  const needsThreshold = (f: (t: number) => SystemUnderTest) => (t: number | null) => {
    if (t === null) throw new Error(`${name} has no default (null) config`);
    return f(t);
  };
  if (name === 'gptcache') {
    console.log('Starting GPTCache sidecar...');
    const g = await startGptcache(upstreamUrl, resolve(values.adapters));
    return { system: needsThreshold(g.system), stop: g.stop };
  }
  if (name === 'litellm') {
    console.log('Starting embeddings endpoint and LiteLLM sidecar...');
    const embedder = await createTransformersEmbedder({ cacheDir: resolve(values['model-cache']) });
    const emb = await startEmbeddingServer(embedder);
    try {
      const l = await startLitellm(upstreamUrl, emb.url, resolve(values.adapters), values.qdrant);
      return {
        system: needsThreshold(l.system),
        stop: async () => {
          await l.stop();
          await emb.close();
        },
      };
    } catch (err) {
      await emb.close();
      throw err;
    }
  }
  if (name === 'omniroute') {
    console.log('Starting embeddings endpoint and OmniRoute...');
    const embedder = await createTransformersEmbedder({ cacheDir: resolve(values['model-cache']) });
    const emb = await startEmbeddingServer(embedder);
    try {
      // Rate limiter off in crowded-cache mode only: it delays upstream calls, not hit decisions.
      const o = await startOmniroute(
        upstreamUrl,
        emb.url,
        resolve(values.external),
        values.mode !== 'crowded',
      );
      return {
        system: o.system,
        stop: async () => {
          await o.stop();
          await emb.close();
        },
      };
    } catch (err) {
      await emb.close();
      throw err;
    }
  }
  console.log('Loading embedding model...');
  const embedder = await createTransformersEmbedder({ cacheDir: resolve(values['model-cache']) });
  await embedder.embed(['warm-up']); // keep model load out of the latency numbers
  let verifier: Verifier | undefined;
  if (name === 'reference+remicache' && values.verifier !== undefined) {
    console.log('Loading verifier model...');
    const key = values.verifier === 'default' ? DEFAULT_MODEL : values.verifier;
    if (!(key in MODELS)) throw new Error(`--verifier: unknown model "${key}"`);
    verifier = await createCrossEncoderVerifier({
      model: key as ModelKey,
      cacheDir: resolve(values['model-cache']),
    });
    await verifier.score('warm-up', 'warm-up'); // keep model load out of the latency numbers
  }
  const checker = name === 'reference+remicache' ? checkerVariant(values, verifier) : undefined;
  const candidates = Number(values.candidates ?? 1);
  if (!(Number.isInteger(candidates) && candidates >= 1))
    throw new Error('--candidates must be a positive integer');
  return {
    system: needsThreshold((threshold) =>
      createReferenceCache({
        threshold,
        embedder,
        upstreamUrl,
        ...(checker ? { checker } : {}),
        ...(candidates > 1 ? { candidates } : {}),
      }),
    ),
    stop: () => Promise.resolve(),
  };
}

const ABLATABLE = ['policy', 'context', 'typos', ...GUARD_NAMES] as const;

/**
 * A remicache checker variant: parts turned off (reference+remicache-no-negation), and/or a
 * verifier with a preset and optional mode/band overrides (reference+remicache+verifier-balanced,
 * reference+remicache+verifier-balanced-gray-h0.95). Only the full checker and the balanced
 * verifier preset without overrides appear in the report's main tables.
 */
function checkerVariant(
  values: { 'checker-disable'?: string; preset?: string; 'verifier-mode'?: string; bands?: string },
  verifier: Verifier | undefined,
) {
  const off = (values['checker-disable'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of off)
    if (!(ABLATABLE as readonly string[]).includes(o))
      throw new Error(`--checker-disable: unknown "${o}" (available: ${ABLATABLE.join(', ')})`);
  const options: CheckerOptions = {
    context: !off.includes('context'),
    typoTolerance: !off.includes('typos'),
    guards: Object.fromEntries(GUARD_NAMES.map((g) => [g, !off.includes(g)])),
    ...(off.includes('policy')
      ? {
          policy: {
            allowMissingTemperature: true,
            allowNonZeroTemperature: true,
            allowToolCalls: true,
          },
        }
      : {}),
  };
  const sorted = ABLATABLE.filter((a) => off.includes(a));
  const preset = values.preset;
  if (preset !== undefined && !(PRESET_NAMES as readonly string[]).includes(preset))
    throw new Error(`--preset must be one of ${PRESET_NAMES.join(', ')}`);
  const mode = values['verifier-mode'];
  if (mode !== undefined && mode !== 'gray' && mode !== 'all')
    throw new Error('--verifier-mode must be gray or all');
  let bands: Bands | undefined;
  if (values.bands !== undefined) {
    const [low, high] = values.bands
      .split(',')
      .map((x) => (x.trim() === '-' ? undefined : Number(x)));
    bands = { ...(low !== undefined ? { low } : {}), ...(high !== undefined ? { high } : {}) };
  }
  if (!verifier && (preset ?? mode ?? bands) !== undefined)
    throw new Error('--preset, --verifier-mode and --bands need --verifier');
  if (verifier) {
    options.verifier = verifier;
    options.preset = (preset ?? 'balanced') as Preset;
    if (mode) options.verifierMode = mode;
    if (bands) options.bands = bands;
  }
  const overrides = [
    ...(mode ? [mode] : []),
    ...(bands?.low !== undefined ? [`l${bands.low.toFixed(2)}`] : []),
    ...(bands?.high !== undefined ? [`h${bands.high.toFixed(2)}`] : []),
  ];
  const base = verifier
    ? `reference+remicache+verifier-${options.preset ?? 'balanced'}`
    : 'reference+remicache';
  const main =
    sorted.length === 0 && overrides.length === 0 && (options.preset ?? 'balanced') === 'balanced';
  const recorded: CheckerOptions = { ...options };
  delete recorded.verifier; // recorded by name below
  return {
    checker: createChecker(options),
    name: [base, ...overrides, ...sorted.map((o) => `no-${o}`)].join('-'),
    config: {
      disabled: sorted,
      options: recorded,
      report: main ? 'main' : 'section',
      ...(verifier
        ? {
            verifier: verifier.name,
            verifier_threshold: verifier.thresholds[options.preset ?? 'balanced'],
            verifier_mode:
              options.verifierMode ?? PRESETS[options.preset ?? 'balanced'].verifierMode,
            bands: options.bands ?? PRESETS[options.preset ?? 'balanced'].bands,
          }
        : {}),
    },
  };
}

async function run(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      split: { type: 'string', default: 'dev' },
      final: { type: 'boolean', default: false },
      systems: { type: 'string', default: 'reference' },
      thresholds: { type: 'string' },
      'checker-disable': { type: 'string' },
      verifier: { type: 'string' },
      preset: { type: 'string' },
      'verifier-mode': { type: 'string' },
      bands: { type: 'string' },
      mode: { type: 'string', default: 'isolated' },
      'cache-size': { type: 'string', default: '5000' },
      hard: { type: 'string', default: 'datasets/crowded/v0.1' },
      easy: { type: 'string', default: 'datasets/raw/downloads/crowded/easy.jsonl' },
      candidates: { type: 'string' },
      stream: { type: 'boolean', default: false },
      limit: { type: 'string' },
      dataset: { type: 'string', default: 'datasets/build/v0.1' },
      out: { type: 'string', default: 'results' },
      'model-cache': { type: 'string', default: '.cache/models' },
      adapters: { type: 'string', default: 'adapters' },
      external: { type: 'string', default: 'external' },
      qdrant: { type: 'string', default: 'http://127.0.0.1:6333' },
      warmup: { type: 'string', default: '20' },
      repeats: { type: 'string', default: '3' },
    },
  });
  const split = values.split;
  if (split !== 'dev' && split !== 'test') throw new Error('--split must be dev or test');
  if (split === 'test' && !values.final)
    throw new Error(
      'The test split is for the final evaluation only. Pass --final, and log the run in docs/DECISIONS.md.',
    );
  if (values.mode !== 'isolated' && values.mode !== 'crowded')
    throw new Error('--mode must be isolated or crowded');
  const crowdedMode = values.mode === 'crowded';
  const systems = values.systems.split(',').map((s) => s.trim());
  for (const s of systems)
    if (!(s in DEFAULT_SWEEPS))
      throw new Error(
        `unknown system "${s}" (available: ${Object.keys(DEFAULT_SWEEPS).join(', ')})`,
      );
  // "default" = the system's shipped config (OmniRoute: vector cache off).
  const override = values.thresholds
    ?.split(',')
    .map((t) => (t.trim() === 'default' ? null : Number(t)));
  if (override?.some((t) => t !== null && !(t >= 0 && t <= 1)))
    throw new Error('--thresholds must be numbers in [0, 1]');
  for (const flag of [
    'checker-disable',
    'verifier',
    'preset',
    'verifier-mode',
    'bands',
    'candidates',
  ] as const)
    if (values[flag] !== undefined && !systems.includes('reference+remicache'))
      throw new Error(`--${flag} only applies to --systems reference+remicache`);

  environment(); // record git state before writing any results
  // Crowded-cache mode has no warmup: the preload warms every system up.
  const protocol: Protocol = {
    warmup_pairs: crowdedMode ? 0 : Number(values.warmup),
    repeats: Number(values.repeats),
  };
  if (!(protocol.warmup_pairs >= 0) || !(protocol.repeats >= 1))
    throw new Error('--warmup must be >= 0 and --repeats >= 1');
  const data = loadSplit(dataPath(values.dataset), split);
  let pairs = data.pairs;
  let subset = 'all';
  if (values.limit !== undefined) {
    const n = Number(values.limit);
    if (!(n > 0)) throw new Error('--limit must be a positive number');
    const step = pairs.length / Math.min(n, pairs.length);
    pairs = Array.from(
      { length: Math.min(n, pairs.length) },
      (_, i) => pairs[Math.floor(i * step)],
    ).filter((p) => p !== undefined);
    subset = `every ${step.toFixed(2)}th pair (${String(pairs.length)})`;
  }

  let cache: ReturnType<typeof composeCache> | undefined;
  let sources: Record<string, { file: string; sha256: string }> = {};
  if (crowdedMode) {
    // With --limit (smoke tests only) the cache holds the subset's A sides plus the distractors.
    const other = loadSplit(dataPath(values.dataset), split === 'dev' ? 'test' : 'dev');
    const hardFile = join(dataPath(values.hard), `hard-${split}.jsonl`);
    const easyFile = resolve(values.easy);
    const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');
    sources = {
      hard: { file: relative(process.cwd(), hardFile), sha256: sha(hardFile) },
      in_domain: {
        file: `${other.split}.jsonl (pair sides of the other split)`,
        sha256: other.fileSha256,
      },
      easy: { file: relative(process.cwd(), easyFile), sha256: sha(easyFile) },
    };
    cache = composeCache(
      pairs,
      {
        hard: readDistractors(hardFile),
        inDomain: other.pairs.flatMap((p) => [p.a, p.b]),
        easy: readDistractors(easyFile),
      },
      Number(values['cache-size']),
      CROWDED_SEED,
    );
    console.log(`Crowded cache: ${JSON.stringify(cache.composition.counts)}`);
  }

  const upstream = await startMockUpstream();
  try {
    for (const name of systems) {
      const started = await startSystem(name, upstream.url, values);
      try {
        for (const threshold of override ?? DEFAULT_SWEEPS[name] ?? []) {
          const system = started.system(threshold);
          const t0 = Date.now();
          let outcomes: PairOutcome[];
          let runProtocol = protocol;
          if (cache) {
            const r = await runCrowded(system, pairs, cache.entries, {
              stream: values.stream,
              repeats: protocol.repeats,
              seed: CROWDED_SEED,
              onProgress: (m) => {
                process.stdout.write(`  ${system.label}: ${m}            \r`);
              },
            });
            outcomes = r.outcomes;
            runProtocol = {
              ...protocol,
              crowded: { composition: cache.composition, sources, preload: r.preload },
            };
          } else
            outcomes = await runIsolated(system, pairs, {
              stream: values.stream,
              warmup: protocol.warmup_pairs,
              repeats: protocol.repeats,
              onProgress: (d) => {
                if (d % 100 === 0)
                  process.stdout.write(
                    `  ${system.label}: ${String(d)}/${String(pairs.length * protocol.repeats)}\r`,
                  );
              },
            });
          const metrics = computeMetrics(outcomes);
          const result = buildResult({
            system: { name: system.name, label: system.label, config: system.config },
            mode: crowdedMode ? 'crowded' : 'isolated',
            stream: values.stream,
            protocol: runProtocol,
            data,
            pairsRun: pairs.length,
            subset,
            metrics,
            outcomes,
          });
          const file = writeResult(resolve(values.out), result);
          const f = (r: number | null) => (r === null ? '–' : `${(100 * r).toFixed(1)}%`);
          const crowdedInfo = runProtocol.crowded
            ? `wrong entry ${f(metrics.wrong_entry_hit_rate?.rate ?? null)}, preload ${runProtocol.crowded.preload.map((p) => `${String(p.seconds)}s`).join('/')}, `
            : '';
          console.log(
            `${system.label}: true hit ${f(metrics.true_hit_rate.rate)}, false hit ${f(metrics.false_hit_rate.rate)}, ${crowdedInfo}` +
              `errors ${String(metrics.errors)}, ${String(Math.round((Date.now() - t0) / 1000))}s -> ${relative(process.cwd(), file)}`,
          );
        }
      } finally {
        await started.stop();
      }
    }
  } finally {
    await upstream.close();
  }
}

function report(argv: string[]): void {
  const { values } = parseArgs({
    args: argv,
    options: {
      in: { type: 'string', default: 'results' },
      out: { type: 'string' },
      split: { type: 'string', default: 'dev' },
      mode: { type: 'string', default: 'isolated' },
      focus: { type: 'string' },
    },
  });
  const mode = values.mode;
  if (mode !== 'isolated' && mode !== 'crowded')
    throw new Error('--mode must be isolated or crowded');
  const suffix = mode === 'crowded' ? '-crowded' : '';
  // On test, every result file is reported (a rerun never hides an earlier test run); on dev,
  // the latest run per configuration.
  const all = readResults(resolve(values.in)).filter(
    (r) => r.dataset.split === values.split && r.mode === mode,
  );
  const runs =
    values.split === 'test'
      ? [...all].sort((a, b) =>
          a.system.label === b.system.label
            ? a.created_at < b.created_at
              ? -1
              : 1
            : a.system.label < b.system.label
              ? -1
              : 1,
        )
      : latestRuns(all);
  if (runs.length === 0) throw new Error(`no ${values.split} results in ${values.in}`);
  const outFile = resolve(values.out ?? `results/report${suffix}.md`);
  const chartDir = join(outFile, '..', 'charts');
  mkdirSync(chartDir, { recursive: true });
  const curve = join(chartDir, `threshold-curve-${values.split}${suffix}.svg`);
  const mainRuns = runs.filter((r) => !isAblation(r) && candidatesOf(r) === undefined);
  writeFileSync(
    curve,
    curveSvg(
      mainRuns,
      `Threshold sweeps, ${values.split} split${mode === 'crowded' ? ', crowded cache' : ''}`,
    ),
  );
  const focus =
    mainRuns.find((r) => r.system.label === values.focus) ??
    mainRuns.find((r) => r.system.label.endsWith('t0.85')) ??
    mainRuns[0];
  const charts: { curve: string; categories?: string } = {
    curve: relative(join(outFile, '..'), curve),
  };
  if (focus) {
    const bars = join(chartDir, `false-hits-by-category-${values.split}${suffix}.svg`);
    writeFileSync(
      bars,
      categoryBarsSvg(focus, `False hit rate by category: ${focus.system.label}, ${values.split}`),
    );
    charts.categories = relative(join(outFile, '..'), bars);
  }
  writeFileSync(outFile, renderMarkdown(runs, charts));
  console.log(
    `Wrote ${relative(process.cwd(), outFile)} (${String(runs.length)} runs) and charts in ${relative(process.cwd(), chartDir)}`,
  );
}

async function verifierScores(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      models: { type: 'string' },
      'file-arch': { type: 'string', default: process.arch },
      threads: { type: 'string', default: 'default' },
      dataset: { type: 'string', default: 'datasets/build/v0.1' },
      'model-cache': { type: 'string', default: '.cache/models' },
      out: { type: 'string', default: 'results/verification' },
    },
  });
  const keys = (values.models?.split(',') ?? Object.keys(MODELS)).map((k) => k.trim());
  for (const k of keys) if (!(k in MODELS)) throw new Error(`unknown model "${k}"`);
  const data = loadSplit(dataPath(values.dataset), 'dev'); // dev only: test stays closed
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  const fileKeys = values['file-arch'].split(',').map((a) => a.trim());
  for (const k of fileKeys)
    if (k !== 'arm64' && k !== 'x64' && k !== 'x64Vnni')
      throw new Error(`--file-arch: unknown "${k}" (arm64, x64, x64Vnni)`);
  const threadList = values.threads
    .split(',')
    .map((t) => (t.trim() === 'default' ? undefined : Number(t)));
  if (threadList.some((t) => t !== undefined && !(Number.isInteger(t) && t > 0)))
    throw new Error('--threads: positive integers or "default"');
  console.log(`hardware: ${JSON.stringify(hardware())}`);
  for (const key of keys as ModelKey[])
    for (const fileKey of fileKeys as FileKey[])
      for (const threads of threadList) {
        const spec: ModelSpec = MODELS[key];
        if (spec.files[fileKey] === undefined) {
          console.log(`${key}: no ${fileKey} file, skipped`);
          continue;
        }
        const opts = {
          model: key,
          cacheDir: resolve(values['model-cache']),
          fileKey,
          ...(threads !== undefined ? { intraOpNumThreads: threads } : {}),
        };
        const t0 = performance.now();
        const one = await createCrossEncoderVerifier({ ...opts, symmetric: false });
        const load_ms = performance.now() - t0;
        const both = await createCrossEncoderVerifier({ ...opts, symmetric: true });
        const { scored, latency } = await scorePairs(data.pairs, one, both);
        const file: VerifierScoresFile = {
          schema: 'remicache-bench/verifier-scores@1',
          created_at: new Date().toISOString(),
          model: one.info.model,
          key,
          revision: one.info.revision,
          file: one.info.file,
          file_arch: fileKey,
          ...(threads !== undefined ? { threads } : {}),
          hardware: hardware(),
          dataset: { version: data.version, split: 'dev', file_sha256: data.fileSha256 },
          latency_ms: latency,
          load_ms,
          pairs: scored,
        };
        const f = join(
          out,
          `m5-verifier-${key}-${fileKey}${threads !== undefined ? `-t${String(threads)}` : ''}.json`,
        );
        writeFileSync(f, JSON.stringify(file, null, 1) + '\n');
        console.log(
          `${key} (${one.info.file}, threads ${threads === undefined ? 'default' : String(threads)}): one direction p50 ${latency.one_order.p50.toFixed(1)} / p99 ${latency.one_order.p99.toFixed(1)} ms; both directions p50 ${latency.both_orders.p50.toFixed(1)} / p99 ${latency.both_orders.p99.toFixed(1)} ms; load ${load_ms.toFixed(0)} ms -> ${relative(process.cwd(), f)}`,
        );
      }
}

const TH_LEVELS = [0.8, 0.9, 0.95] as const;
/** End-to-end true-hit loss the verifier may cost versus guards alone, per preset (fixed before scoring). */
const PRESET_TH_LOSS = { strict: 0.1, balanced: 0.05, lenient: 0.02 } as const;

function verifierReport(argv: string[]): void {
  const { values } = parseArgs({
    args: argv,
    options: {
      in: { type: 'string', default: 'results/verification' },
      results: { type: 'string', default: 'results' },
    },
  });
  const dir = resolve(values.in);
  const allFiles = readdirSync(dir)
    .filter((f) => /^m5-verifier-.*\.json$/.test(f))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as VerifierScoresFile);
  if (allFiles.length === 0) throw new Error(`no m5-verifier-*.json in ${values.in}`);
  // Thread-count variants only change latency (scores are the same computation), so the AUC,
  // threshold and agreement tables use the default-thread files; the latency table shows all.
  const files = allFiles.filter((f) => f.threads === undefined);
  // The M4 checker alone (threshold 0) defines which pairs pass the guards.
  const m4 = latestRuns(readResults(resolve(values.results))).find(
    (r) => r.system.label === 'reference+remicache-t0.00' && r.dataset.split === 'dev',
  );
  if (!m4) throw new Error('no reference+remicache-t0.00 dev result (M4 checker alone)');
  const passed = new Set(m4.outcomes.filter((o) => o.hit).map((o) => o.id));
  const reuseTotal = m4.outcomes.filter((o) => o.label === 'reuse').length;
  const rejectTotal = m4.outcomes.length - reuseTotal;
  const pct = (x: number | null | undefined) => (x == null ? '–' : `${(100 * x).toFixed(1)}%`);
  const variants = files.flatMap((f) => {
    const base = { f, name: `${f.key} (${f.file})` };
    // NLI: one direction (cached -> incoming) or both (min: both must entail). Binary: one order
    // or both averaged. Matches createCrossEncoderVerifier's scoring.
    const isNli = f.model.includes('nli');
    return [
      { ...base, name: `${base.name}, one direction`, sym: false, s: (p: ScoredPair) => p.ab },
      {
        ...base,
        name: `${base.name}, both directions`,
        sym: true,
        s: isNli ? (p: ScoredPair) => Math.min(p.ab, p.ba) : (p: ScoredPair) => (p.ab + p.ba) / 2,
      },
    ];
  });
  const lines: string[] = [
    '# M5 verifier model comparison (dev)',
    '',
    'Generated by `remicache-bench verifier-report` from `results/verification/m5-verifier-*.json`. Dev split only.',
    '',
    '## All 301 dev pairs (model choice)',
    '',
    'Each candidate scored every dev pair (cached = A, incoming = B), including pairs the guards reject. ROC AUC is threshold-free: the probability a reuse pair scores above a reject pair. FH @ TH x: false hit rate at the highest threshold that keeps x of reuse pairs. "Both directions" scores both orders in one batched call (NLI: minimum entailment; binary models: average); "one direction" scores cached → incoming. Latency is per call on the hardware below.',
    '',
    '| model (file) | AUC all | AUC templated | AUC freeform | FH @ TH 80% | FH @ TH 90% | FH @ TH 95% | templated FH @ TH 90% | freeform FH @ TH 90% | p50 / p99 ms per call |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const v of variants) {
    const split = (origin?: string) => {
      const ps = v.f.pairs.filter((p) => origin === undefined || p.origin === origin);
      return {
        pos: ps.filter((p) => p.label === 'reuse').map(v.s),
        neg: ps.filter((p) => p.label === 'reject').map(v.s),
      };
    };
    const all = split();
    const t = split('template');
    const ff = split('freeform');
    const lat = v.sym ? v.f.latency_ms.both_orders : v.f.latency_ms.one_order;
    lines.push(
      `| ${v.name} | ${rocAuc(all.pos, all.neg)?.toFixed(3) ?? '–'} | ${rocAuc(t.pos, t.neg)?.toFixed(3) ?? '–'} | ${rocAuc(ff.pos, ff.neg)?.toFixed(3) ?? '–'} | ${TH_LEVELS.map((l) => pct(falseHitAtTrueHit(all.pos, all.neg, l)?.fh)).join(' | ')} | ${pct(falseHitAtTrueHit(t.pos, t.neg, 0.9)?.fh)} | ${pct(falseHitAtTrueHit(ff.pos, ff.neg, 0.9)?.fh)} | ${lat.p50.toFixed(1)} / ${lat.p99.toFixed(1)} |`,
    );
  }
  lines.push(
    '',
    '## Latency per call (all files and thread counts)',
    '',
    'Each verifier call scores one pair, one call at a time after 10 warmup calls; n calls per row. Threads: ONNX Runtime intra-op threads ("default" = the runtime default). Load time includes any first download.',
    '',
    '| model (file) | threads | one direction p50 / p99 ms | both directions p50 / p99 ms | hardware | load ms | n |',
    '| --- | ---: | --- | --- | --- | ---: | ---: |',
  );
  for (const f of allFiles) {
    const o = f.latency_ms.one_order;
    const b = f.latency_ms.both_orders;
    lines.push(
      `| ${f.key} (${f.file}) | ${f.threads === undefined ? 'default' : String(f.threads)} | ${o.p50.toFixed(1)} / ${o.p99.toFixed(1)} | ${b.p50.toFixed(1)} / ${b.p99.toFixed(1)} | ${Object.entries(
        f.hardware,
      )
        .map(([k, v]) => `${k} ${String(v)}`)
        .join(', ')} | ${f.load_ms.toFixed(0)} | ${String(o.n)} |`,
    );
  }
  lines.push(
    '',
    '## Guard-passed pairs (threshold setting)',
    '',
    `Pairs that pass the M4 checker alone (\`${m4.run_id}\`): ${String(passed.size)} of ${String(m4.outcomes.length)}. Per preset, the threshold is the highest one that costs at most the stated end-to-end true-hit loss versus guards alone (strict ${pct(PRESET_TH_LOSS.strict)}, balanced ${pct(PRESET_TH_LOSS.balanced)}, lenient ${pct(PRESET_TH_LOSS.lenient)}; rule fixed before scoring). End-to-end rates are over all ${String(reuseTotal)} reuse and ${String(rejectTotal)} reject pairs, with the verifier on every guard-passed pair (all mode).`,
    '',
    `Guards alone: true hit ${pct(m4.metrics.true_hit_rate.rate)}, false hit ${pct(m4.metrics.false_hit_rate.rate)}.`,
    '',
    '**Which thresholds each row uses:** "rule threshold" is recomputed by the rule above from this file\'s scores; the rates in the row use it. "Registry (in use)" is the value in `packages/remicache-verifier/src/models.ts`, which the package and the bench runs use. Until a final model and direction mode are chosen, the registry holds the round-1 values for `nli-deberta-xsmall` (set on its batched both-direction ARM scores) and neutral 0.5 for the other candidates, so rows with other models or modes are not in use.',
    '',
    '| model (file) | preset | rule threshold | registry (in use) | true hit | false hit | templated FH | freeform FH |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  );
  for (const v of variants) {
    const gp = v.f.pairs.filter((p) => passed.has(p.id));
    const gpReuse = gp
      .filter((p) => p.label === 'reuse')
      .map(v.s)
      .sort((a, b) => b - a);
    for (const [preset, loss] of Object.entries(PRESET_TH_LOSS)) {
      const maxDrop = Math.floor(loss * reuseTotal + 1e-9); // reuse pairs the verifier may reject
      const thr = gpReuse[gpReuse.length - 1 - maxDrop] ?? 0;
      const hit = (p: ScoredPair) => passed.has(p.id) && v.s(p) >= thr;
      const rate = (ps: ScoredPair[], label: string) => {
        const s = ps.filter((p) => p.label === label);
        return s.length ? s.filter(hit).length / s.length : null;
      };
      const ps = v.f.pairs;
      lines.push(
        `| ${v.name} | ${preset} | ${thr.toFixed(4)} | ${String(MODELS[v.f.key as ModelKey].thresholds[preset as keyof typeof PRESET_TH_LOSS])} | ${pct(rate(ps, 'reuse'))} | ${pct(rate(ps, 'reject'))} | ${pct(
          rate(
            ps.filter((p) => p.origin === 'template'),
            'reject',
          ),
        )} | ${pct(
          rate(
            ps.filter((p) => p.origin === 'freeform'),
            'reject',
          ),
        )} |`,
      );
    }
  }
  // File variants of one model (ARM, AVX2, AVX-512 VNNI) scored on the same machine.
  const byKey = new Map<string, VerifierScoresFile[]>();
  for (const f of files) byKey.set(f.key, [...(byKey.get(f.key) ?? []), f]);
  const multi = [...byKey.values()].filter((fs) => fs.length > 1);
  if (multi.length > 0) {
    lines.push(
      '',
      '## File variants (same machine)',
      '',
      'Each file compared with the first (ARM where scored). Score: one direction. Flips: guard-passed pairs whose both-direction decision at the registry balanced threshold differs.',
      '',
      '| model | files | max abs score difference | mean abs difference | flips (reject / reuse pairs) |',
      '| --- | --- | ---: | ---: | ---: |',
    );
    for (const fs of multi) {
      const [a, ...rest] = fs as [VerifierScoresFile, ...VerifierScoresFile[]];
      const thr = MODELS[a.key as ModelKey].thresholds.balanced;
      const both = (p: ScoredPair) =>
        a.model.includes('nli') ? Math.min(p.ab, p.ba) : (p.ab + p.ba) / 2;
      for (const b of rest) {
        const d = a.pairs.map((p, i) => Math.abs(p.ab - (b.pairs[i]?.ab ?? Number.NaN)));
        const flips = a.pairs.filter((p, i) => {
          const q = b.pairs[i];
          return q !== undefined && passed.has(p.id) && both(p) >= thr !== both(q) >= thr;
        });
        lines.push(
          `| ${a.key} | ${a.file} vs ${b.file} | ${Math.max(...d).toFixed(4)} | ${(d.reduce((s, x) => s + x, 0) / d.length).toFixed(4)} | ${String(flips.filter((p) => p.label === 'reject').length)} / ${String(flips.filter((p) => p.label === 'reuse').length)} |`,
        );
      }
    }
  }
  const outFile = join(dir, 'm5-verifier-report.md');
  writeFileSync(outFile, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  console.log(`Wrote ${relative(process.cwd(), outFile)}`);
}
async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'run') await run(rest);
  else if (cmd === 'report') report(rest);
  else if (cmd === 'verifier-scores') await verifierScores(rest);
  else if (cmd === 'verifier-report') verifierReport(rest);
  else if (cmd === 'mock-upstream') {
    const { values } = parseArgs({
      args: rest,
      options: { port: { type: 'string', default: '8787' } },
    });
    const m = await startMockUpstream(Number(values.port));
    console.log(`mock upstream listening on ${m.url}`);
  } else {
    console.log(USAGE);
    if (cmd !== undefined && cmd !== 'help' && cmd !== '--help') process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
