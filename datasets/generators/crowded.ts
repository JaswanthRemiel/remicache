// Crowded-cache distractors (M6). Two kinds of extra cache entries that compete with a split's A
// sides:
// - hard: rendered from the split's own template seeds with two slots changed at once (never a
//   synonym or a "covered" alternative), so each differs in meaning from every pair side of its
//   seed. Derived from our own seeds, so committed under datasets/crowded/ (CC-BY-4.0).
// - easy: real human-written prompts from Dolly 15k (CC BY-SA 3.0) and oasst1 (Apache-2.0),
//   downloaded at pinned revisions and built locally. Never committed (see datasets/LICENSES.md).
// Usage: node datasets/dist/crowded.js hard|easy
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Pair, RequestShape } from 'remicache-bench';
import { DEFAULT_MODEL, DEFAULT_SYSTEM } from './generate.js';
import { DATASET_VERSION, DATASETS_DIR, loadInputs, type TemplateSeed } from './inputs.js';
import { rngFor, shuffle } from './rng.js';
import { parseTemplate, render } from './template.js';

export interface Distractor {
  id: string;
  source: string;
  request: RequestShape;
}

const request = (text: string): RequestShape => ({
  messages: [{ role: 'user', content: text }],
  system: DEFAULT_SYSTEM,
  model: DEFAULT_MODEL,
  params: { temperature: 0 },
});
export const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();
const finalUser = (r: RequestShape): string =>
  r.messages.findLast((m) => m.role === 'user')?.content ?? '';

/** Texts of every pair side (both splits): no distractor may equal one. */
export function pairTexts(pairs: Pair[]): Set<string> {
  return new Set(pairs.flatMap((p) => [norm(finalUser(p.a)), norm(finalUser(p.b))]));
}

/** Every two-slot change of a template seed, using only meaning-changing, non-covered values. */
export function hardFromSeed(seed: Pick<TemplateSeed, 'id' | 'text'>): string[] {
  const t = parseTemplate(seed.text);
  const out: string[] = [];
  const values = t.slots.map((s) => s.alts.filter((a) => !s.covered.includes(a)));
  for (let i = 0; i < t.slots.length; i++)
    for (let j = i + 1; j < t.slots.length; j++)
      for (const vi of values[i] ?? [])
        for (const vj of values[j] ?? []) {
          // render() takes one override; apply the second by rendering slot j into a copy.
          const parts = [...t.parts];
          const slots = t.slots.map((s, k) => (k === j ? { ...s, base: vj } : s));
          out.push(render({ parts, slots }, { slot: i, value: vi }));
        }
  return out;
}

export function hardDistractors(
  seeds: Pick<TemplateSeed, 'id' | 'text'>[],
  splitSeeds: Set<string>,
  exclude: Set<string>,
  split: string,
): Distractor[] {
  const seen = new Set(exclude);
  const out: Distractor[] = [];
  for (const seed of [...seeds].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    if (!splitSeeds.has(seed.id)) continue;
    for (const text of hardFromSeed(seed)) {
      if (seen.has(norm(text))) continue;
      seen.add(norm(text));
      out.push({
        id: `hard-${seed.id}-${String(out.length)}`,
        source: `seed:${seed.id}`,
        request: request(text),
      });
    }
  }
  return shuffle(out, rngFor(`crowded:hard:${split}`));
}

const HARMFUL = ['spam', 'pii', 'not_appropriate', 'hate_speech', 'sexual_content'];
const MAX_CHARS = 400;
const MIN_CHARS = 15;
const DOLLY_CATEGORIES = new Set([
  'open_qa',
  'general_qa',
  'brainstorming',
  'creative_writing',
  'classification',
]);

/** Dolly rows without reference text (no Wikipedia passages), in the allowed categories. */
export function dollyPrompts(jsonl: string): { id: string; text: string }[] {
  return jsonl
    .split('\n')
    .filter(Boolean)
    .map((l, i) => ({
      i,
      r: JSON.parse(l) as { instruction: string; context: string; category: string },
    }))
    .filter(({ r }) => r.context.trim() === '' && DOLLY_CATEGORIES.has(r.category))
    .map(({ i, r }) => ({ id: `dolly-${String(i)}`, text: r.instruction.trim() }));
}

interface OasstMessage {
  message_id: string;
  parent_id: string | null;
  text: string;
  role: string;
  lang: string;
  deleted: boolean;
  review_result: boolean | null;
  labels?: Record<string, { value: number }> | null;
}

/** oasst1 English conversation-opening prompts that passed review and carry no harm/PII label. */
export function oasstPrompts(jsonl: string): { id: string; text: string }[] {
  return jsonl
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as OasstMessage)
    .filter(
      (m) =>
        m.role === 'prompter' &&
        m.parent_id === null &&
        m.lang === 'en' &&
        !m.deleted &&
        m.review_result === true &&
        HARMFUL.every((h) => (m.labels?.[h]?.value ?? 0) === 0),
    )
    .map((m) => ({ id: `oasst-${m.message_id}`, text: m.text.trim() }));
}

export function easyDistractors(
  sources: { source: string; prompts: { id: string; text: string }[] }[],
  exclude: Set<string>,
): Distractor[] {
  const seen = new Set(exclude);
  const out: Distractor[] = [];
  for (const { source, prompts } of sources)
    for (const p of prompts) {
      const n = norm(p.text);
      if (p.text.length < MIN_CHARS || p.text.length > MAX_CHARS || seen.has(n)) continue;
      seen.add(n);
      out.push({ id: p.id, source, request: request(p.text) });
    }
  return shuffle(out, rngFor('crowded:easy'));
}

/** Pinned downloads: Hugging Face dataset revisions and the files' sha256. */
export const EASY_SOURCES = {
  dolly: {
    url: 'https://huggingface.co/datasets/databricks/databricks-dolly-15k/resolve/bdd27f4d94b9c1f951818a7da7fd7aeea5dbff1a/databricks-dolly-15k.jsonl',
    file: 'databricks-dolly-15k.jsonl',
    sha256: '2df9083338b4abd6bceb5635764dab5d833b393b55759dffb0959b6fcbf794ec',
    license: 'CC BY-SA 3.0',
  },
  oasst1: {
    url: 'https://huggingface.co/datasets/OpenAssistant/oasst1/resolve/fdf72ae0827c1cda404aff25b6603abec9e3399b/2023-04-12_oasst_prompts.messages.jsonl.gz',
    file: 'oasst_prompts.messages.jsonl.gz',
    sha256: '621ccd86a6ef320ca4e24c137121bd4b39bcc7a0df839f0897fcc965ef2076ed',
    license: 'Apache-2.0',
  },
} as const;

export const CROWDED_DIR = join(DATASETS_DIR, 'crowded', DATASET_VERSION);
export const EASY_DIR = join(DATASETS_DIR, 'raw', 'downloads', 'crowded');
export const EASY_FILE = join(EASY_DIR, 'easy.jsonl');

async function download(s: (typeof EASY_SOURCES)[keyof typeof EASY_SOURCES]): Promise<Buffer> {
  const path = join(EASY_DIR, s.file);
  if (!existsSync(path)) {
    const res = await fetch(s.url);
    if (!res.ok) throw new Error(`${s.url} -> ${String(res.status)}`);
    mkdirSync(EASY_DIR, { recursive: true });
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  const buf = readFileSync(path);
  const got = createHash('sha256').update(buf).digest('hex');
  if (got !== s.sha256) throw new Error(`${path}: sha256 ${got}, expected ${s.sha256}`);
  return buf;
}

const lines = (d: Distractor[]) => d.map((x) => JSON.stringify(x)).join('\n') + '\n';

function loadPairs(): Pair[] {
  return (['dev', 'test'] as const).flatMap((s) =>
    readFileSync(join(DATASETS_DIR, 'build', DATASET_VERSION, `${s}.jsonl`), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Pair),
  );
}

async function main(cmd: string | undefined): Promise<void> {
  const pairs = loadPairs();
  const exclude = pairTexts(pairs);
  if (cmd === 'hard') {
    const { templates } = loadInputs();
    mkdirSync(CROWDED_DIR, { recursive: true });
    for (const split of ['dev', 'test'] as const) {
      const seeds = new Set(pairs.filter((p) => p.split === split).map((p) => p.seed_id));
      const d = hardDistractors(templates, seeds, exclude, split);
      writeFileSync(join(CROWDED_DIR, `hard-${split}.jsonl`), lines(d));
      console.log(`hard-${split}.jsonl: ${String(d.length)} distractors`);
    }
  } else if (cmd === 'easy') {
    const dolly = dollyPrompts((await download(EASY_SOURCES.dolly)).toString('utf8'));
    const oasst = oasstPrompts(gunzipSync(await download(EASY_SOURCES.oasst1)).toString('utf8'));
    const d = easyDistractors(
      [
        { source: 'dolly', prompts: dolly },
        { source: 'oasst1', prompts: oasst },
      ],
      exclude,
    );
    writeFileSync(EASY_FILE, lines(d));
    const by = (s: string) => d.filter((x) => x.source === s).length;
    console.log(
      `${EASY_FILE}: ${String(d.length)} distractors (dolly ${String(by('dolly'))}, oasst1 ${String(by('oasst1'))}); not committed`,
    );
  } else {
    console.error('usage: crowded.js hard|easy');
    process.exitCode = 1;
  }
}

if (process.argv[1]?.endsWith('crowded.js')) await main(process.argv[2]);
