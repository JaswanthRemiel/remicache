#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createChecker, GUARD_NAMES, type CheckerOptions } from 'remicache';
import { loadSplit } from './dataset/load.js';
import { createTransformersEmbedder } from './embedder.js';
import { computeMetrics } from './metrics.js';
import { startMockUpstream } from './mock-upstream.js';
import { categoryBarsSvg, curveSvg, isAblation, latestRuns, renderMarkdown } from './report.js';
import { buildResult, environment, readResults, writeResult } from './results.js';
import { runIsolated } from './runner.js';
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
    --thresholds 0.85,...   override every system's default threshold sweep (0 = every nearest entry is a candidate)
    --checker-disable LIST  reference+remicache ablation: turn off any of ${['policy', 'context', 'typos', ...GUARD_NAMES].join(', ')}
    --adapters DIR          Python adapter dir with venvs (default adapters)
    --external DIR          separately installed apps, e.g. external/omniroute (default external)
    --qdrant URL            Qdrant for LiteLLM's semantic cache (default http://127.0.0.1:6333)
    --mode isolated         (only isolated so far)
    --stream                send streaming requests
    --limit N               run an evenly spaced subset of N pairs (smoke tests)
    --dataset DIR           built dataset dir (default datasets/build/v0.1)
    --out DIR               results dir (default results)
    --model-cache DIR       embedding model cache (default .cache/models)
    --warmup N              pairs run and discarded before timing, per system (default 20)
    --repeats N             timed passes over all pairs, for stable latency percentiles (default 3)
  report         Write a Markdown report and SVG charts from result files
    --in DIR                (default results)  --out FILE (default results/report.md)
    --split dev|test        only runs on this split (default dev)
    --focus LABEL           run used for the per-category chart (default the 0.85 run, else the first)
  mock-upstream  Start the fake OpenAI-compatible server
    --port N                (default 8787)
`;

// Default threshold sweeps. GPTCache's scale is its own (hit when cosine >= 2t - 1), so its sweep
// differs; systems are compared at operating points, not at equal thresholds.
// null = the system's shipped default config (no semantic threshold to sweep).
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
      const o = await startOmniroute(upstreamUrl, emb.url, resolve(values.external));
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
  const checker =
    name === 'reference+remicache' ? checkerVariant(values['checker-disable']) : undefined;
  return {
    system: needsThreshold((threshold) =>
      createReferenceCache({ threshold, embedder, upstreamUrl, ...(checker ? { checker } : {}) }),
    ),
    stop: () => Promise.resolve(),
  };
}

const ABLATABLE = ['policy', 'context', 'typos', ...GUARD_NAMES] as const;

/** A remicache checker with the given parts turned off, named e.g. reference+remicache-no-negation. */
function checkerVariant(disable = '') {
  const off = disable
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
  return {
    checker: createChecker(options),
    name: ['reference+remicache', ...sorted.map((o) => `no-${o}`)].join('-'),
    config: { disabled: sorted, options },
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
      mode: { type: 'string', default: 'isolated' },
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
  if (values.mode !== 'isolated') throw new Error('only --mode isolated is implemented');
  const systems = values.systems.split(',').map((s) => s.trim());
  for (const s of systems)
    if (!(s in DEFAULT_SWEEPS))
      throw new Error(
        `unknown system "${s}" (available: ${Object.keys(DEFAULT_SWEEPS).join(', ')})`,
      );
  const override = values.thresholds?.split(',').map(Number);
  if (override?.some((t) => !(t >= 0 && t <= 1)))
    throw new Error('--thresholds must be numbers in [0, 1]');
  if (values['checker-disable'] !== undefined && !systems.includes('reference+remicache'))
    throw new Error('--checker-disable only applies to --systems reference+remicache');

  environment(); // record git state before writing any results
  const protocol = { warmup_pairs: Number(values.warmup), repeats: Number(values.repeats) };
  if (!(protocol.warmup_pairs >= 0) || !(protocol.repeats >= 1))
    throw new Error('--warmup must be >= 0 and --repeats >= 1');
  const data = loadSplit(resolve(values.dataset), split);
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

  const upstream = await startMockUpstream();
  try {
    for (const name of systems) {
      const started = await startSystem(name, upstream.url, values);
      try {
        for (const threshold of override ?? DEFAULT_SWEEPS[name] ?? []) {
          const system = started.system(threshold);
          const t0 = Date.now();
          const outcomes = await runIsolated(system, pairs, {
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
            stream: values.stream,
            protocol,
            data,
            pairsRun: pairs.length,
            subset,
            metrics,
            outcomes,
          });
          const file = writeResult(resolve(values.out), result);
          const f = (r: number | null) => (r === null ? '–' : `${(100 * r).toFixed(1)}%`);
          console.log(
            `${system.label}: true hit ${f(metrics.true_hit_rate.rate)}, false hit ${f(metrics.false_hit_rate.rate)}, ` +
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
      out: { type: 'string', default: 'results/report.md' },
      split: { type: 'string', default: 'dev' },
      focus: { type: 'string' },
    },
  });
  const runs = latestRuns(readResults(resolve(values.in))).filter(
    (r) => r.dataset.split === values.split,
  );
  if (runs.length === 0) throw new Error(`no ${values.split} results in ${values.in}`);
  const outFile = resolve(values.out);
  const chartDir = join(outFile, '..', 'charts');
  mkdirSync(chartDir, { recursive: true });
  const curve = join(chartDir, `threshold-curve-${values.split}.svg`);
  const mainRuns = runs.filter((r) => !isAblation(r));
  writeFileSync(curve, curveSvg(mainRuns, `Threshold sweeps, ${values.split} split`));
  const focus =
    mainRuns.find((r) => r.system.label === values.focus) ??
    mainRuns.find((r) => r.system.label.endsWith('t0.85')) ??
    mainRuns[0];
  const charts: { curve: string; categories?: string } = {
    curve: relative(join(outFile, '..'), curve),
  };
  if (focus) {
    const bars = join(chartDir, `false-hits-by-category-${values.split}.svg`);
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

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'run') await run(rest);
  else if (cmd === 'report') report(rest);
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
