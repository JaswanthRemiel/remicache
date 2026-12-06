import { canonicalJson } from './dataset/canonical.js';
import { CATEGORIES } from './dataset/schema.js';
import { computeMetrics, latencyStats, type Metrics, type Rate } from './metrics.js';
import type { ResultFile } from './results.js';

const pct = (x: number | null) => (x === null ? '–' : `${(100 * x).toFixed(1)}%`);
const rateCell = (r: Rate) =>
  r.rate === null ? '–' : `${pct(r.rate)} (${pct(r.ci?.[0] ?? null)}–${pct(r.ci?.[1] ?? null)})`;
const short = (r: Rate) =>
  r.rate === null
    ? '–'
    : `${(100 * r.rate).toFixed(0)}% [${(100 * (r.ci?.[0] ?? 0)).toFixed(0)}–${(100 * (r.ci?.[1] ?? 0)).toFixed(0)}] n=${String(r.n)}`;
/** B latency for hits or misses only: a miss also waits for the upstream call. */
const latCell = (r: ResultFile, hit: boolean) => {
  const sel = r.outcomes.filter((o) => o.error === undefined && o.hit === hit);
  if (sel.length === 0) return '–';
  const l = latencyStats(sel, (o) => o.latency_samples_ms.b);
  return `${l.p50.toFixed(1)} / ${l.p99.toFixed(1)} ms (n=${String(sel.length)})`;
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Categories where only the wording of the final message changes (no context/params change). */
export const WORDING_CATEGORIES: readonly string[] = CATEGORIES.filter(
  (c) => c !== 'context' && c !== 'params',
);
export const OPERATING_POINTS = [0.8, 0.85, 0.9] as const;

/** A system family is one system + config, minus the threshold being swept. */
export function familyOf(r: ResultFile): { key: string; label: string } {
  const rest = Object.fromEntries(
    Object.entries(r.system.config).filter(([k]) => k !== 'threshold' && k !== 'default_threshold'),
  );
  return {
    key: `${r.system.name}|${canonicalJson(rest)}`,
    label: r.system.label.replace(/-t\d+(\.\d+)?$/, ''),
  };
}

/**
 * False hit rate at a target true hit rate, linearly interpolated between adjacent points of a
 * threshold sweep (sorted by true hit rate). Null when the sweep never reaches the target.
 */
export function falseHitAt(points: { th: number; fh: number }[], target: number): number | null {
  const s = [...points].sort((a, b) => a.th - b.th || a.fh - b.fh);
  for (const [i, p] of s.entries()) {
    if (p.th === target) return p.fh;
    const q = s[i + 1];
    if (q && p.th < target && target < q.th)
      return p.fh + ((q.fh - p.fh) * (target - p.th)) / (q.th - p.th);
  }
  return null;
}

/** Rates over a subset of categories, recomputed from per-pair outcomes. */
export function subsetMetrics(r: ResultFile, categories: readonly string[]): Metrics {
  return computeMetrics(
    r.outcomes.filter((o) => categories.includes(o.category)),
    r.metrics.bootstrap,
  );
}

/** Neutral notes on each system's version and setup, shown in the report. */
export const SYSTEM_NOTES: Record<string, string> = {
  reference:
    'Reference naive cache (this repo): embeds the last user message with `Xenova/all-MiniLM-L6-v2` (pinned revision), cosine similarity, nearest neighbour, threshold.',
  gptcache:
    'GPTCache 0.1.44, the latest PyPI release, published 2024-08-01. Config follows the README example "OpenAI API + GPTCache, similar search cache" (README.md:136-161 at tag 0.1.44): `Onnx()` embedding (`GPTCache/paraphrase-albert-onnx`), sqlite + faiss, `SearchDistanceEvaluation()`, via the openai adapter, which embeds the last message by default. Threshold scale: a hit means cosine ≥ 2t − 1 (0.80 is cosine ≥ 0.60), so compare it at operating points.',
  litellm:
    "LiteLLM 1.110.3 semantic cache (`qdrant-semantic`). Embeddings come from the bench's local MiniLM endpoint, which is not LiteLLM's documented default (`text-embedding-ada-002`, a paid API). By design, LiteLLM embeds all messages joined (system prompt included), only matches entries with the same model and request params, and skips requests with more than 4 messages (counted as misses). Our setup adds three packages beyond a plain `pip install litellm==1.110.3`: `fastapi`, `orjson` and `soundfile`. In this version any SDK cache hit imports proxy-only modules and fails with `ModuleNotFoundError: fastapi` without them (fixed upstream in BerriAI/litellm#52339, so far only in the 1.112.0-rc.1 pre-release). `litellm[proxy]` would also work but pulls in `litellm-enterprise`; see DECISIONS.md.",
  omniroute:
    "OmniRoute 3.8.54. Its vector (semantic) cache is off by default. When enabled, by design it applies only to requests with explicit `temperature: 0`, at most 3 messages and no output-shaping params. Requests it doesn't cache count as misses. Embeddings come from the bench's local MiniLM endpoint, but it embeds different text from the reference: role-prefixed lines including the system prompt (`system: …\nuser: …`), not the last user message alone. The shared prefix raises similarity on every pair, so its wording-only false hit rate differs from the reference's despite the same model. Its exact-match response cache is on in both configs. Its default provider rate limiter (at least 350 ms between upstream calls, 60 requests per minute) is left on; the benchmark's sequential request rate triggers it, so its miss latency mostly reflects that limiter (waits of about 39 s at each 60-request boundary), not cache overhead. Read its hit column for cache overhead.",
};

SYSTEM_NOTES['reference+remicache'] =
  'The reference cache wrapped with the remicache checker v0.1 (policy gate, context guard, structural guards; no verifier, no similarity bands). The nearest entry at or above the threshold is reused only if the checker says `reuse`; otherwise the request goes upstream. Threshold 0 sends every nearest entry to the checker, so that run measures the checker on its own. Ablation variants (`reference+remicache-no-<part>`) turn one part off and are shown only in the Ablation section.';

SYSTEM_NOTES['reference+remicache+verifier-balanced'] =
  'reference+remicache with the `remicache-verifier` cross-encoder (`cross-encoder/nli-deberta-v3-xsmall`, int8, entailment in both directions) at the `balanced` preset: the verifier runs on every pair that passes the guards (all mode) and can only turn a reuse into a reject. Model and thresholds were chosen on dev (docs/DECISIONS.md, M5). The strict and lenient presets and the mode/band grid are in the Verifier modes section.';

/** Known limitations per system, listed in the report when that system has runs. */
export const SYSTEM_LIMITATIONS: Record<string, string> = {
  litellm: 'LiteLLM tested non-streaming only.',
  'reference+remicache':
    'reference+remicache: by design (fail closed), any system prompt difference is rejected, including the one-sentence → default pair labeled `reuse`, and earlier turns must match after whitespace and case normalization (typos or extra "thanks" turns are rejected). The structural guards are rules, not a language model: synonyms that change a guarded word ("peak" vs "highest"), aliases not in the word lists ("acetaminophen", "LTCG" vs "long term capital gains") and implicit vs explicit information are rejected, while swapped everyday nouns ("cats" vs "dogs") are not caught; see docs/METHODOLOGY.md.',
};

/** The checker variant a run belongs to: [] for the full checker, else the parts turned off. */
export function disabledParts(r: ResultFile): string[] | undefined {
  const c = r.system.config.checker as { disabled?: string[] } | undefined;
  return c ? (c.disabled ?? []) : undefined;
}
/**
 * Variants reported only in their own sections: ablations (parts turned off) and verifier
 * variants other than the balanced preset without overrides (config.checker.report).
 */
export const isAblation = (r: ResultFile) => {
  const c = r.system.config.checker as { report?: string } | undefined;
  return (disabledParts(r)?.length ?? 0) > 0 || c?.report === 'section';
};

/** Latest result per (system label, split, stream), sorted by label. */
export function latestRuns(results: ResultFile[]): ResultFile[] {
  const byKey = new Map<string, ResultFile>();
  for (const r of results) {
    const k = `${r.system.label}|${r.dataset.split}|${String(r.stream)}|${r.dataset.subset}`;
    const prev = byKey.get(k);
    if (!prev || prev.created_at < r.created_at) byKey.set(k, r);
  }
  return [...byKey.values()].sort((a, b) => (a.system.label < b.system.label ? -1 : 1));
}

/** Crowded-cache extra: reference+remicache checking several nearest candidates (top-k). */
export const candidatesOf = (r: ResultFile) => r.system.config.candidates as number | undefined;

export function renderMarkdown(
  given: ResultFile[],
  charts: { curve?: string; categories?: string },
): string {
  const extras = given.filter((r) => candidatesOf(r) !== undefined);
  const allRuns = given.filter((r) => candidatesOf(r) === undefined);
  const runs = allRuns.filter((r) => !isAblation(r));
  const first = runs[0];
  if (!first) return '# RemiCache Bench report\n\nNo results.\n';
  const crowded = first.mode === 'crowded';
  const lines: string[] = [];
  lines.push(
    crowded ? '# RemiCache Bench report: crowded-cache mode' : '# RemiCache Bench report',
    '',
  );
  lines.push(
    'Generated by `remicache-bench report` from the result files listed at the end. Do not edit by hand.',
    '',
  );
  const versions = [
    ...new Set(runs.map((r) => `${r.dataset.version} ${r.dataset.split} (${r.dataset.subset})`)),
  ];
  lines.push(`- Dataset: ${versions.join('; ')}`);
  if (first.dataset.pending_review > 0)
    lines.push(
      `- **Draft dataset:** ${String(first.dataset.pending_review)} freeform pairs in this split are still pending review; numbers may change.`,
    );
  if (crowded)
    lines.push(
      '- **Crowded-cache mode: adversarial pairs in a crowded cache, not representative traffic.** One cache per run is preloaded with every A side of the split plus distractors, then every B side is sent. This shows how a cache behaves when many similar entries compete on hard cases, not how often those cases occur in production, and not a production hit rate or saving.',
      "- Each B is classified black-box by the cached response it gets: its pair's **own A**; an **equivalent** entry (B's exact request cached by another pair, or an entry the dataset labels `reuse` for B), which is a right answer; or **another entry** (another A, a distractor or an earlier B), a wrong answer whatever the label (a **wrong-entry hit**). True hit rate = share of `reuse` pairs given a right answer from cache. False hit rate = share of `reject` pairs given a wrong answer from cache. Precision = share of cache hits that were right. Upstream calls avoided = share of B requests answered from cache, right or wrong.",
      '- OmniRoute runs with its provider rate limiter off in this mode (it delays upstream calls, not hit decisions; DECISIONS.md), so its miss latency is not comparable here and is not shown.',
    );
  else
    lines.push(
      '- **These rates are measured on adversarial near-duplicate pairs, not representative traffic.** They show how a cache behaves on hard cases, not how often those cases occur in production. Crowded-cache mode (many competing entries) is reported separately.',
    );
  lines.push(
    `- Mode: ${first.mode}; streaming: ${first.stream ? 'yes' : 'no'}; warmup ${String(first.protocol.warmup_pairs)} pairs; ${String(first.protocol.repeats)} timed repeats (each latency percentile is the median of the per-repeat percentiles)`,
  );
  lines.push(
    `- Rates: 95% percentile bootstrap intervals (${String(first.metrics.bootstrap.iterations)} resamples, seed ${String(first.metrics.bootstrap.seed)}).`,
  );
  lines.push(
    '- Percentile bootstrap intervals collapse to a point when a group is all hits or all misses (shown as [100–100] or [0–0]); with small n the real uncertainty is wider.',
    '- Latency is split into hits and misses: a miss also waits for the upstream (here the local mock), so the overall tail grows with the miss share. Cache overhead is best read from the hit column.',
    ...(crowded
      ? []
      : [
          '- True hit rate = share of `reuse` pairs answered from cache. False hit rate = share of `reject` pairs answered from cache. Precision = share of cache hits that were correct.',
        ]),
    '',
  );

  const names = [...new Set(runs.map((r) => r.system.name))].sort();
  lines.push('## Systems', '');
  for (const n of names) {
    let note = SYSTEM_NOTES[n] ?? 'no notes';
    // The isolated-mode limiter sentence is wrong here: crowded-cache mode turns the limiter off.
    if (crowded && n === 'omniroute')
      note = note.replace(
        / Its default provider rate limiter.*$/s,
        ' Its default provider rate limiter is off in this mode (see above). Each run uses one cache key per repeat, so all entries of a repeat share one vector cache.',
      );
    lines.push(`- **${n}**: ${note}`);
  }
  lines.push('');

  lines.push('## Summary', '');
  lines.push(
    '| system | true hit rate | false hit rate | precision | errors | B latency p50 / p99: hits | misses |',
  );
  lines.push('| --- | --- | --- | --- | ---: | --- | --- |');
  for (const r of runs) {
    const m = r.metrics;
    lines.push(
      `| ${r.system.label} | ${rateCell(m.true_hit_rate)} | ${rateCell(m.false_hit_rate)} | ${rateCell(m.precision)} | ${String(m.errors)} | ${latCell(r, true)} | ${crowded && r.system.name === 'omniroute' ? '– (limiter off)' : latCell(r, false)} |`,
    );
  }
  lines.push('');
  if (charts.curve) lines.push(`![True hit rate vs false hit rate](${charts.curve})`, '');
  if (crowded) lines.push(...crowdedSection(runs, extras));

  // Operating points: thresholds mean different things across embedding models, so systems are
  // compared at a fixed true hit rate instead.
  const subsets = new Map(
    runs.map((r) => [
      r,
      {
        wording: subsetMetrics(r, WORDING_CATEGORIES),
        cp: subsetMetrics(r, ['context', 'params']),
      },
    ]),
  );
  const families = new Map<string, { label: string; runs: ResultFile[] }>();
  for (const r of runs) {
    const f = familyOf(r);
    const entry = families.get(f.key) ?? { label: f.label, runs: [] };
    entry.runs.push(r);
    families.set(f.key, entry);
  }
  lines.push('## Operating points', '');
  lines.push(
    'False hit rate at a fixed true hit rate, linearly interpolated between adjacent points of each system\'s threshold sweep. Compare systems here, not at equal raw thresholds: a threshold means different things for different embedding models and similarity functions. No confidence intervals (interpolated); "not reached" means no swept threshold reaches that true hit rate.',
    '',
  );
  const opCols = OPERATING_POINTS.map((t) => `${String(t * 100)}%`);
  lines.push(
    `| system | sweep points | ${opCols.map((c) => `FH @ TH ${c}`).join(' | ')} | ${opCols.map((c) => `wording FH @ TH ${c}`).join(' | ')} |`,
  );
  lines.push(
    `| --- | ---: | ${opCols.map(() => '---:').join(' | ')} | ${opCols.map(() => '---:').join(' | ')} |`,
  );
  for (const f of families.values()) {
    const all = f.runs.flatMap((r) =>
      r.metrics.true_hit_rate.rate !== null && r.metrics.false_hit_rate.rate !== null
        ? [{ th: r.metrics.true_hit_rate.rate, fh: r.metrics.false_hit_rate.rate }]
        : [],
    );
    const wording = f.runs.flatMap((r) => {
      const m = subsets.get(r)?.wording;
      return m && m.true_hit_rate.rate !== null && m.false_hit_rate.rate !== null
        ? [{ th: m.true_hit_rate.rate, fh: m.false_hit_rate.rate }]
        : [];
    });
    const cell = (v: number | null) => (v === null ? 'not reached' : pct(v));
    lines.push(
      `| ${f.label} | ${String(f.runs.length)} | ${OPERATING_POINTS.map((t) => cell(falseHitAt(all, t))).join(' | ')} | ${OPERATING_POINTS.map((t) => cell(falseHitAt(wording, t))).join(' | ')} |`,
    );
  }
  lines.push('');

  lines.push('## Wording changes vs context/params changes', '');
  lines.push(
    `Wording categories (${WORDING_CATEGORIES.join(', ')}) change only the final message. Context and params pairs keep the final message identical and change earlier turns, system prompt, model, sampling params or tools. The reference cache embeds only the last user message by design, so it can't distinguish context/params pairs: its result there is expected, not a tuning problem.`,
    '',
  );
  lines.push(
    '| system | wording: true hit | wording: false hit | context+params: true hit | context+params: false hit |',
  );
  lines.push('| --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const sm = subsets.get(r);
    if (sm)
      lines.push(
        `| ${r.system.label} | ${rateCell(sm.wording.true_hit_rate)} | ${rateCell(sm.wording.false_hit_rate)} | ${rateCell(sm.cp.true_hit_rate)} | ${rateCell(sm.cp.false_hit_rate)} |`,
      );
  }
  lines.push('');

  lines.push(
    '## Category mix',
    '',
    'Pairs per category in this split (the summary rates depend on this mix).',
    '',
  );
  lines.push('| category | reuse | reject |', '| --- | ---: | ---: |');
  for (const c of CATEGORIES) {
    const g = first.metrics.by_category[c];
    if (g) lines.push(`| ${c} | ${String(g.true_hit_rate.n)} | ${String(g.false_hit_rate.n)} |`);
  }
  lines.push('');

  for (const [title, key] of [
    ['False hit rate by category', 'false_hit_rate'],
    ['True hit rate by category', 'true_hit_rate'],
  ] as const) {
    lines.push(
      `## ${title}`,
      '',
      'Rate [95% CI] n. Per-category samples are small; use these to find problems, not to make claims.',
      '',
    );
    lines.push(`| category | ${runs.map((r) => r.system.label).join(' | ')} |`);
    lines.push(`| --- | ${runs.map(() => '---').join(' | ')} |`);
    for (const c of CATEGORIES) {
      const cells = runs.map((r) => {
        const g = r.metrics.by_category[c];
        return g ? short(g[key]) : '–';
      });
      if (cells.some((x) => !x.startsWith('–'))) lines.push(`| ${c} | ${cells.join(' | ')} |`);
    }
    lines.push('');
    if (key === 'false_hit_rate' && charts.categories)
      lines.push(`![False hit rate by category](${charts.categories})`, '');
  }

  lines.push('## Templated vs freeform pairs', '');
  lines.push(
    `| system | ${['template', 'freeform'].flatMap((o) => [`${o} true hit`, `${o} false hit`]).join(' | ')} |`,
  );
  lines.push('| --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const cells = ['template', 'freeform'].flatMap((o) => {
      const g = r.metrics.by_origin[o];
      return g ? [short(g.true_hit_rate), short(g.false_hit_rate)] : ['–', '–'];
    });
    lines.push(`| ${r.system.label} | ${cells.join(' | ')} |`);
  }
  lines.push('');

  const hasVerifier = (r: ResultFile) =>
    (r.system.config.checker as { verifier?: string } | undefined)?.verifier !== undefined;
  const checkerRuns = allRuns.filter((r) => disabledParts(r) !== undefined && !hasVerifier(r));
  if (checkerRuns.length > 0) lines.push(...ablationSection(checkerRuns));
  const verifierRuns = allRuns.filter(
    (r) => hasVerifier(r) && (disabledParts(r)?.length ?? 0) === 0,
  );
  if (verifierRuns.length > 0)
    lines.push(
      ...verifierSection(
        verifierRuns,
        checkerRuns.filter((r) => (disabledParts(r)?.length ?? 0) === 0),
      ),
    );
  if (checkerRuns.length + verifierRuns.length > 0) lines.push(...checkerLatencySection(runs));

  const failed = allRuns.flatMap((r) =>
    r.outcomes.filter((o) => o.error !== undefined).map((o) => ({ r, o })),
  );
  lines.push('## Pair errors and repeat disagreements', '');
  if (failed.length === 0)
    lines.push(
      'None: every pair in every run decided the same way in every repeat, with no errors.',
      '',
    );
  else
    lines.push(
      'Every pair whose run errored or whose hit decision differed across repeats (counted as errors, not as hits).',
      '',
      '| run | pair | label | hit per repeat | error |',
      '| --- | --- | --- | --- | --- |',
      ...failed.map(
        ({ r, o }) =>
          `| ${r.run_id} | ${o.id} | ${o.label} | ${(o.hit_repeats ?? []).map((h) => (h ? 'hit' : 'miss')).join(', ') || '–'} | ${esc(o.error ?? '')} |`,
      ),
      '',
    );

  const limits = [...new Set(runs.map((r) => r.system.name))].flatMap((n) => {
    const l = SYSTEM_LIMITATIONS[n];
    return l ? [`- ${l}`] : [];
  });
  if (limits.length > 0) lines.push('## Limitations', '', ...limits, '');

  lines.push('## Runs', '');
  lines.push('| run id | git commit | dirty | node | config |', '| --- | --- | --- | --- | --- |');
  for (const r of allRuns)
    lines.push(
      `| ${r.run_id} | ${(r.environment.git_commit ?? '?').slice(0, 10)} | ${String(r.environment.git_dirty)} | ${r.environment.node} | \`${JSON.stringify(r.system.config)}\` |`,
    );
  lines.push('');
  return lines.join('\n');
}

const thresholdOf = (r: ResultFile) => r.system.config.threshold as number | undefined;

function crowdedSection(runs: ResultFile[], extras: ResultFile[]): string[] {
  const c = runs[0]?.protocol.crowded;
  if (!c) return [];
  const n = c.composition.counts;
  const lines = [
    '## Crowded cache',
    '',
    `Every run preloads the same ${String(c.composition.size)} entries in the same seeded order (seed ${String(c.composition.seed)}): ${String(n.a)} unique A sides, ${String(n.hard)} hard distractors (two slots of this split's own seed templates changed at once), ${String(n.in_domain)} in-domain distractors (pair sides of the other split) and ${String(n.easy)} easy distractors (human-written prompts from Dolly 15k and oasst1, built locally). No distractor has the text of a pair side of this split. B sides are then sent in a seeded order, and B misses are cached as they happen. "Absorbed" counts preload requests the cache already answered from an earlier entry (so they added no entry); a B whose A was absorbed can only get a wrong-entry hit.`,
    '',
    `Sources: ${Object.entries(c.sources)
      .map(([k, v]) => `${k} \`${v.file}\` (sha256 ${v.sha256.slice(0, 12)})`)
      .join('; ')}.`,
    '',
    '| system | wrong-entry hits | equivalent-entry hits | upstream calls avoided | preload s per repeat | absorbed entries (A sides) |',
    '| --- | --- | ---: | --- | --- | --- |',
  ];
  const row = (r: ResultFile) => {
    const m = r.metrics;
    const p = r.protocol.crowded?.preload ?? [];
    const eq = r.outcomes.filter((o) => o.hit_entry === 'equivalent').length;
    return `| ${r.system.label} | ${m.wrong_entry_hit_rate ? rateCell(m.wrong_entry_hit_rate) : '–'} | ${String(eq)} | ${m.upstream_calls_avoided ? rateCell(m.upstream_calls_avoided) : '–'} | ${p.map((x) => String(x.seconds)).join(' / ')} | ${p.map((x) => `${String(x.absorbed)} (${String(x.absorbed_a)})`).join(' / ')} |`;
  };
  lines.push(...runs.map(row), '');
  if (extras.length > 0) {
    lines.push(
      '### Extra: checking the 3 nearest candidates (not the primary result)',
      '',
      'reference+remicache normally checks only the nearest entry above the threshold. This labelled extra checks up to the 3 nearest, nearest first, and reuses the first the checker accepts. Nearest-only stays the primary result.',
      '',
      '| run | true hit rate | false hit rate | wrong-entry hits | nearest-only: true / false / wrong-entry |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const r of extras) {
      const base = runs.find(
        (x) => x.system.name === r.system.name && thresholdOf(x) === thresholdOf(r),
      );
      const m = r.metrics;
      const b = base?.metrics;
      lines.push(
        `| ${r.system.label} | ${rateCell(m.true_hit_rate)} | ${rateCell(m.false_hit_rate)} | ${m.wrong_entry_hit_rate ? rateCell(m.wrong_entry_hit_rate) : '–'} | ${b ? `${short(b.true_hit_rate)} / ${short(b.false_hit_rate)} / ${b.wrong_entry_hit_rate ? short(b.wrong_entry_hit_rate) : '–'}` : 'no nearest-only run'} |`,
      );
    }
    lines.push('');
  }
  return lines;
}

function ablationSection(checkerRuns: ResultFile[]): string[] {
  const variants = new Map<string, ResultFile[]>();
  for (const r of checkerRuns) {
    const k = (disabledParts(r) ?? []).join(', ');
    variants.set(k, [...(variants.get(k) ?? []), r]);
  }
  const full = variants.get('') ?? [];
  const at = (rs: ResultFile[], t: number) => rs.find((r) => thresholdOf(r) === t)?.metrics;
  const fullAlone = at(full, 0);
  const pp = (x: number | null | undefined, y: number | null | undefined) =>
    x == null || y == null ? '–' : `${x - y >= 0 ? '+' : ''}${(100 * (x - y)).toFixed(1)}`;
  const lines = [
    '## Ablation',
    '',
    'reference+remicache with one part of the checker turned off. "Alone" is threshold 0: every nearest entry goes to the checker, so it measures the checker without the similarity threshold. Δ is the change versus the full checker alone, in percentage points: a part is pulling its weight if turning it off raises the false hit rate.',
    '',
    `| variant | ${OPERATING_POINTS.map((t) => `FH @ TH ${String(t * 100)}%`).join(' | ')} | t0.80 TH | t0.80 FH | alone TH | alone FH | Δ alone TH | Δ alone FH |`,
    `| --- | ${OPERATING_POINTS.map(() => '---:').join(' | ')} | ---: | ---: | ---: | ---: | ---: | ---: |`,
  ];
  const order = [...variants.keys()].sort((a, b) =>
    a === '' ? -1 : b === '' ? 1 : a < b ? -1 : 1,
  );
  for (const k of order) {
    const rs = variants.get(k) ?? [];
    const pts = rs.flatMap((r) =>
      r.metrics.true_hit_rate.rate !== null && r.metrics.false_hit_rate.rate !== null
        ? [{ th: r.metrics.true_hit_rate.rate, fh: r.metrics.false_hit_rate.rate }]
        : [],
    );
    const m80 = at(rs, 0.8);
    const alone = at(rs, 0);
    const cell = (v: number | null) => (v === null ? 'not reached' : pct(v));
    lines.push(
      `| ${k === '' ? '**all on**' : `no ${k}`} | ${OPERATING_POINTS.map((t) => cell(falseHitAt(pts, t))).join(' | ')} | ${pct(m80?.true_hit_rate.rate ?? null)} | ${pct(m80?.false_hit_rate.rate ?? null)} | ${pct(alone?.true_hit_rate.rate ?? null)} | ${pct(alone?.false_hit_rate.rate ?? null)} | ${k === '' ? '' : pp(alone?.true_hit_rate.rate, fullAlone?.true_hit_rate.rate)} | ${k === '' ? '' : pp(alone?.false_hit_rate.rate, fullAlone?.false_hit_rate.rate)} |`,
    );
  }
  lines.push('');
  return lines;
}

function verifierSection(verifierRuns: ResultFile[], guardsOnly: ResultFile[]): string[] {
  const families = new Map<string, ResultFile[]>();
  for (const r of [...guardsOnly, ...verifierRuns])
    families.set(r.system.name, [...(families.get(r.system.name) ?? []), r]);
  const lines = [
    '## Verifier modes',
    '',
    'reference+remicache with the M5 verifier, by preset and by mode/band overrides (the first row is guards only). "Alone" is threshold 0 (every nearest entry goes to the checker). Verifier calls: share of all pairs where the verifier ran (alone run); verifier rejections: reject pairs and reuse pairs it turned from reuse into reject. Checker latency includes the verifier: p50 / p99 over all decisions of the alone run, and p99 over the decisions where the verifier ran.',
    '',
    `| variant | verifier threshold | ${OPERATING_POINTS.map((t) => `FH @ TH ${String(t * 100)}%`).join(' | ')} | alone TH | alone FH | templated FH | freeform FH | verifier calls | verifier rejections (reject / reuse) | latency p50 / p99 ms | p99 with verifier ms |`,
    `| --- | ---: | ${OPERATING_POINTS.map(() => '---:').join(' | ')} | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
  ];
  for (const [name, rs] of families) {
    const cfg = rs[0]?.system.config.checker as { verifier_threshold?: number } | undefined;
    const pts = rs.flatMap((r) =>
      r.metrics.true_hit_rate.rate !== null && r.metrics.false_hit_rate.rate !== null
        ? [{ th: r.metrics.true_hit_rate.rate, fh: r.metrics.false_hit_rate.rate }]
        : [],
    );
    const alone = rs.find((r) => thresholdOf(r) === 0);
    const am = alone?.metrics;
    const out = alone?.outcomes ?? [];
    const called = out.filter((o) => o.checker?.stage === 'verifier');
    const vrej = called.filter((o) => o.checker?.verdict === 'reject');
    const lat = out.filter((o) => (o.checker?.latency_ms.length ?? 0) > 0);
    const l = lat.length ? latencyStats(lat, (o) => o.checker?.latency_ms ?? []) : undefined;
    const lv = called.length ? latencyStats(called, (o) => o.checker?.latency_ms ?? []) : undefined;
    const cell = (v: number | null) => (v === null ? 'not reached' : pct(v));
    lines.push(
      `| ${name} | ${cfg?.verifier_threshold?.toString() ?? '–'} | ${OPERATING_POINTS.map((t) => cell(falseHitAt(pts, t))).join(' | ')} | ${pct(am?.true_hit_rate.rate ?? null)} | ${pct(am?.false_hit_rate.rate ?? null)} | ${pct(am?.by_origin.template?.false_hit_rate.rate ?? null)} | ${pct(am?.by_origin.freeform?.false_hit_rate.rate ?? null)} | ${out.length ? pct(called.length / out.length) : '–'} | ${String(vrej.filter((o) => o.label === 'reject').length)} / ${String(vrej.filter((o) => o.label === 'reuse').length)} | ${l ? `${l.p50.toFixed(2)} / ${l.p99.toFixed(2)}` : '–'} | ${lv ? lv.p99.toFixed(2) : '–'} |`,
    );
  }
  lines.push('');
  return lines;
}

function checkerLatencySection(runs: ResultFile[]): string[] {
  const rows = runs.flatMap((r) => {
    const sel = r.outcomes.filter((o) => o.checker && o.checker.latency_ms.length > 0);
    if (sel.length === 0) return [];
    const l = latencyStats(sel, (o) => o.checker?.latency_ms ?? []);
    return [
      `| ${r.system.label} | ${l.p50.toFixed(3)} | ${l.p99.toFixed(3)} | ${String(sel.length)} |`,
    ];
  });
  if (rows.length === 0) return [];
  return [
    '## Checker latency',
    '',
    "Time inside `check()` per decision, guards only (no verifier), for the pairs whose nearest entry passed the threshold; median of the per-repeat percentiles. The word list loads before the first timed check. The cache's own hit latency (embedding + search) is in the Summary.",
    '',
    '| run | p50 ms | p99 ms | decisions |',
    '| --- | ---: | ---: | ---: |',
    ...rows,
    '',
  ];
}

// Charts: static SVG for the README. Colors: the dataviz reference palette, slots 1-6 (blue,
// orange, aqua, yellow, magenta, green), validated on adjacent pairs in light and dark mode with
// its validate_palette.js (docs/DECISIONS.md, M7); <title> elements give native hover tooltips.
const STYLE = `<style>
  .bg{fill:#ffffff}.t1{fill:#191919}.t2{fill:#666666}.grid{stroke:#e7e7e7}.guide{stroke:#c2c2c2;stroke-dasharray:4 4}
  .s1{fill:#257de0;stroke:#257de0}.s2{fill:#f47230;stroke:#f47230}.s3{fill:#00b894;stroke:#00b894}.s4{fill:#f2a600;stroke:#f2a600}.s5{fill:#ee7fac;stroke:#ee7fac}.s6{fill:#008a17;stroke:#008a17}
  .line{fill:none !important;stroke-width:2}.ring{stroke:#ffffff;stroke-width:2}.ci{stroke:#666666;stroke-width:1.5}
  @media (prefers-color-scheme: dark){
    .bg{fill:#191919}.t1{fill:#efefef}.t2{fill:#9c9c9c}.grid{stroke:#303030}.guide{stroke:#474747}
    .s1{fill:#338ced;stroke:#338ced}.s2{fill:#e76624;stroke:#e76624}.s3{fill:#00a888;stroke:#00a888}.s4{fill:#d28e05;stroke:#d28e05}.s5{fill:#e24d8b;stroke:#e24d8b}.s6{fill:#0aac23;stroke:#0aac23}
    .ring{stroke:#191919}.ci{stroke:#9c9c9c}
  }
  text{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:12px}
</style>`;
const MAX_SERIES = 6; // palette slots validated adjacent-pair in both modes (dataviz reference palette)
// Color follows the system, not its sort position, so adding a system doesn't repaint the others.
// omniroute-default (one point near the origin: exact-match cache only) gave its slot to the
// checker in M4; it stays in every table.
const SLOT_ORDER = [
  'reference',
  'reference+remicache',
  'gptcache',
  'litellm',
  'omniroute',
  'reference+remicache+verifier-balanced',
];
// Chart-only display names (the legend column is narrow); tables keep the run labels.
const CHART_NAMES: Record<string, string> = {
  'reference+remicache': 'RemiCache guards',
  'reference+remicache+verifier-balanced': 'RemiCache balanced',
};
const chartName = (label: string) => CHART_NAMES[label] ?? label;

/**
 * True hit rate (y) vs false hit rate (x): one series per system family, one point per swept
 * threshold, with dashed guides at the operating-point true hit rates.
 */
export function curveSvg(runs: ResultFile[], title: string): string {
  const W = 640,
    H = 400,
    L = 56,
    R = 150,
    T = 40,
    B = 48;
  const x = (v: number) => L + v * (W - L - R);
  const y = (v: number) => H - B - v * (H - T - B);
  const families = new Map<
    string,
    { label: string; pts: { r: ResultFile; fx: number; ty: number; th: number }[] }
  >();
  for (const r of runs) {
    const fx = r.metrics.false_hit_rate.rate;
    const ty = r.metrics.true_hit_rate.rate;
    if (fx === null || ty === null) continue;
    const f = familyOf(r);
    const e = families.get(f.key) ?? { label: f.label, pts: [] };
    e.pts.push({ r, fx, ty, th: Number(r.system.config.threshold) });
    families.set(f.key, e);
  }
  // shortcut: series past the 6th are dropped from the chart (still in the tables); facet if more systems are added.
  const slotOf = (label: string) => {
    const i = SLOT_ORDER.indexOf(label);
    return i === -1
      ? SLOT_ORDER.length + [...families.values()].findIndex((f) => f.label === label)
      : i;
  };
  const series = [...families.values()]
    .map((f) => ({ ...f, slot: slotOf(f.label) }))
    .filter((f) => f.slot < MAX_SERIES);
  const single = series.length === 1;
  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(W)} ${String(H)}" width="${String(W)}" height="${String(H)}" role="img" aria-label="${esc(title)}">`,
    STYLE,
  );
  out.push(`<rect class="bg" width="${String(W)}" height="${String(H)}" rx="8"/>`);
  out.push(`<text class="t1" x="${String(L)}" y="22" font-weight="600">${esc(title)}</text>`);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    out.push(
      `<line class="grid" x1="${String(L)}" x2="${String(W - R)}" y1="${String(y(t))}" y2="${String(y(t))}"/>`,
    );
    out.push(
      `<line class="grid" y1="${String(T)}" y2="${String(H - B)}" x1="${String(x(t))}" x2="${String(x(t))}"/>`,
    );
    out.push(
      `<text class="t2" x="${String(L - 8)}" y="${String(y(t) + 4)}" text-anchor="end">${String(t * 100)}%</text>`,
    );
    out.push(
      `<text class="t2" x="${String(x(t))}" y="${String(H - B + 18)}" text-anchor="middle">${String(t * 100)}%</text>`,
    );
  }
  for (const t of OPERATING_POINTS) {
    out.push(
      `<line class="guide" x1="${String(L)}" x2="${String(W - R)}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`,
    );
    out.push(
      `<text class="t2" x="${String(W - R + 6)}" y="${(y(t) + 4).toFixed(1)}">TH ${String(t * 100)}%</text>`,
    );
  }
  out.push(
    `<text class="t2" x="${String((L + W - R) / 2)}" y="${String(H - 10)}" text-anchor="middle">False hit rate (reject pairs served from cache) — lower is better</text>`,
  );
  out.push(
    `<text class="t2" transform="translate(16 ${String((T + H - B) / 2)}) rotate(-90)" text-anchor="middle">True hit rate (reuse pairs served) — higher is better</text>`,
  );
  const endLabels: { text: string; px: number; py: number; maxPx: number }[] = [];
  series.forEach((f) => {
    const cls = `s${String(f.slot + 1)}`;
    const pts = [...f.pts].sort((a, b) => a.th - b.th);
    if (pts.length > 1)
      out.push(
        `<polyline class="line ${cls}" fill="none" points="${pts.map((p) => `${x(p.fx).toFixed(1)},${y(p.ty).toFixed(1)}`).join(' ')}"/>`,
      );
    pts.forEach((p, i) => {
      const cx = x(p.fx).toFixed(1),
        cy = y(p.ty).toFixed(1);
      out.push(
        `<g><title>${esc(p.r.system.label)}: true hit ${pct(p.ty)}, false hit ${pct(p.fx)}</title><circle class="${cls} ring" cx="${cx}" cy="${cy}" r="5"/></g>`,
      );
      // One series: label every threshold, alternating below/above so neighbours don't collide.
      if (single && Number.isFinite(p.th))
        out.push(
          `<text class="t2" x="${cx}" y="${(y(p.ty) + (i % 2 === 0 ? 20 : -12)).toFixed(1)}" text-anchor="middle">t=${p.th.toFixed(2)}</text>`,
        );
    });
    // Several series: direct-label each at its highest-threshold end (the ends spread out
    // there; at low thresholds every system converges near 100%/100%), plus a legend.
    const end = pts.at(-1);
    if (!single && end)
      endLabels.push({
        text: chartName(f.label),
        px: x(end.fx),
        py: y(end.ty) + 4,
        // skip only this series' points near the label's height (they would sit under the text)
        maxPx: Math.max(
          ...pts.filter((p) => Math.abs(y(p.ty) - y(end.ty)) < 12).map((p) => x(p.fx)),
        ),
      });
  });
  // End labels go left of the end point (that side of a curve's low-threshold end is empty),
  // or right of it near the y-axis; then labels closer than 14px vertically are pushed apart.
  endLabels.sort((a, b) => a.py - b.py);
  endLabels.forEach((l, i) => {
    const prev = endLabels[i - 1];
    if (prev && l.py - prev.py < 14) l.py = prev.py + 14;
    const left = l.px - 9 - 7 * l.text.length > L;
    out.push(
      `<text class="t1" x="${(left ? l.px - 9 : l.maxPx + 9).toFixed(1)}" y="${l.py.toFixed(1)}"${left ? ' text-anchor="end"' : ''}>${esc(l.text)}</text>`,
    );
  });
  if (!single)
    series.forEach((f, si) => {
      const ly = y(0.5) + si * 18; // below the operating-point guide labels
      out.push(
        `<rect class="s${String(f.slot + 1)}" x="${String(W - R + 6)}" y="${String(ly - 9)}" width="10" height="10" rx="2"/>`,
      );
      out.push(
        `<text class="t1" x="${String(W - R + 22)}" y="${String(ly)}">${esc(chartName(f.label))}</text>`,
      );
    });
  out.push('</svg>');
  return out.join('\n') + '\n';
}

/** Horizontal bars: false hit rate per category for one run, with 95% CI whiskers. */
export function categoryBarsSvg(run: ResultFile, title: string): string {
  const rows = CATEGORIES.flatMap((c) => {
    const r = run.metrics.by_category[c]?.false_hit_rate;
    return r && r.rate !== null ? [{ c, r: r as Rate & { rate: number } }] : [];
  }).sort((a, b) => b.r.rate - a.r.rate);
  const rowH = 26,
    L = 120,
    R = 64,
    T = 44,
    B = 36,
    W = 560;
  const H = T + rows.length * rowH + B;
  const x = (v: number) => L + v * (W - L - R);
  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(W)} ${String(H)}" width="${String(W)}" height="${String(H)}" role="img" aria-label="${esc(title)}">`,
    STYLE,
  );
  out.push(`<rect class="bg" width="${String(W)}" height="${String(H)}" rx="8"/>`);
  out.push(`<text class="t1" x="16" y="24" font-weight="600">${esc(title)}</text>`);
  for (const t of [0, 0.5, 1]) {
    out.push(
      `<line class="grid" y1="${String(T - 6)}" y2="${String(H - B)}" x1="${String(x(t))}" x2="${String(x(t))}"/>`,
    );
    out.push(
      `<text class="t2" x="${String(x(t))}" y="${String(H - B + 18)}" text-anchor="middle">${String(t * 100)}%</text>`,
    );
  }
  rows.forEach(({ c, r }, i) => {
    const yc = T + i * rowH + rowH / 2;
    const w = Math.max(0, x(r.rate) - L);
    const [lo, hi] = r.ci ?? [r.rate, r.rate];
    out.push(
      `<text class="t2" x="${String(L - 8)}" y="${String(yc + 4)}" text-anchor="end">${c}</text>`,
    );
    // Bar with a 4px rounded data end, anchored square at the baseline.
    const h = 14,
      top = yc - h / 2,
      rad = Math.min(4, w);
    const path =
      w <= 0
        ? ''
        : `M${String(L)},${String(top)} h${(w - rad).toFixed(1)} a${String(rad)},${String(rad)} 0 0 1 ${String(rad)},${String(rad)} v${String(h - 2 * rad)} a${String(rad)},${String(rad)} 0 0 1 -${String(rad)},${String(rad)} h-${(w - rad).toFixed(1)} z`;
    out.push(
      `<g><title>${c}: ${pct(r.rate)} of ${String(r.n)} reject pairs served from cache (95% CI ${pct(lo)}–${pct(hi)})</title>`,
    );
    out.push(
      `<rect x="${String(L)}" y="${String(yc - rowH / 2)}" width="${String(W - L - R)}" height="${String(rowH)}" fill="transparent"/>`,
    );
    if (path) out.push(`<path class="s1" d="${path}"/>`);
    out.push(
      `<line class="ci" x1="${x(lo).toFixed(1)}" x2="${x(hi).toFixed(1)}" y1="${String(yc)}" y2="${String(yc)}"/></g>`,
    );
    out.push(
      `<text class="t2" x="${(x(Math.max(hi, r.rate)) + 6).toFixed(1)}" y="${String(yc + 4)}">${pct(r.rate)}</text>`,
    );
  });
  out.push('</svg>');
  return out.join('\n') + '\n';
}
