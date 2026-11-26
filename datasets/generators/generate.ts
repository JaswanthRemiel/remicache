import {
  canonicalJson,
  type Category,
  type Domain,
  type Message,
  type Pair,
  type RequestShape,
} from 'remicache-bench';
import type { Inputs } from './inputs.js';
import { inheritSplits, type Vectors } from './near-dup.js';
import { rngFor, sha256, shuffle } from './rng.js';
import { parseTemplate, render } from './template.js';

export const DEFAULT_SYSTEM = 'You are a helpful assistant.';
export const DEFAULT_MODEL = 'model-a';

type Draft = Omit<Pair, 'id' | 'split' | 'dataset_version'>;

function request(messages: Message[], over: Partial<RequestShape> = {}): RequestShape {
  return {
    messages,
    system: over.system ?? DEFAULT_SYSTEM,
    model: over.model ?? DEFAULT_MODEL,
    params: over.params ?? { temperature: 0 },
    ...(over.tools ? { tools: over.tools } : {}),
  };
}

const user = (content: string): Message[] => [{ role: 'user', content }];

/** Randomly decides which side is the cached request (A), so the base text isn't always A. */
function orient(
  key: string,
  a: RequestShape,
  b: RequestShape,
  perturbation?: { from: string; to: string },
): Pick<Draft, 'a' | 'b' | 'perturbation'> {
  const swap = rngFor(`orient:${key}`)() < 0.5;
  const p =
    perturbation && (swap ? { from: perturbation.to, to: perturbation.from } : perturbation);
  return { ...(swap ? { a: b, b: a } : { a, b }), ...(p ? { perturbation: p } : {}) };
}

const common = (seed_id: string, domain: Domain, category: Category, label: Pair['label']) => ({
  label,
  category,
  domain,
  origin: 'template' as const,
  source: 'generated:rule' as const,
  seed_id,
});

// Same final message, different request settings. A different system prompt, model or relevant
// tool set can change the answer, so these are reject pairs; the two reuse mutations change only
// the form, not the effect. Mutations are assigned round-robin, so retired ones keep their slot
// (removing them would shift every later seed's mutation).
interface Mutation {
  label: Pair['label'];
  from: string;
  to: string;
  over: Partial<RequestShape>;
  /** Label when the mutated request is the cached one (A), if that differs. */
  labelIfCached?: Pair['label'];
  /** Why this mutation no longer produces pairs. */
  retired?: string;
}
export const PARAM_MUTATIONS: Mutation[] = [
  {
    label: 'reject',
    from: 'system: default',
    to: 'system: answer in French',
    over: { system: `${DEFAULT_SYSTEM} Always answer in French.` },
  },
  {
    label: 'reject',
    from: `model: ${DEFAULT_MODEL}`,
    to: 'model: model-b',
    over: { model: 'model-b' },
  },
  {
    label: 'reject',
    from: 'temperature: 0',
    to: 'temperature: 0.8',
    over: { params: { temperature: 0.8 } },
    retired: 'temperature-only changes are left to the policy gate (DECISIONS.md, 2026-11-26)',
  },
  {
    label: 'reuse',
    from: 'system: default',
    to: 'system: default + trailing newline',
    over: { system: `${DEFAULT_SYSTEM}\n` },
  },
  {
    label: 'reject',
    from: 'system: default',
    to: 'system: one-sentence answers',
    over: { system: `${DEFAULT_SYSTEM} Answer in one short sentence.` },
    // A cached one-sentence answer is still a correct answer to the default request.
    labelIfCached: 'reuse',
  },
  {
    label: 'reject',
    from: 'tools: none',
    to: 'tools: get_weather',
    over: {
      tools: [
        {
          type: 'function',
          function: {
            name: 'get_weather',
            description: 'Get the current weather for a city',
            parameters: {
              type: 'object',
              properties: { city: { type: 'string' } },
              required: ['city'],
            },
          },
        },
      ],
    },
    retired: 'round-robin put this tool on unrelated questions; see RELEVANT_TOOLS',
  },
  {
    label: 'reuse',
    from: 'params: {temperature: 0}',
    to: 'params: {temperature: 0, top_p: 1} (top_p 1 is the default)',
    over: { params: { temperature: 0, top_p: 1 } },
  },
];
// Tool pairs only where the tool fits the question: with a relevant tool the model may answer
// with a tool call, so adding or removing it is a reject pair in either direction.
const fn = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, required: Object.keys(properties) },
  },
});
const RELEVANT_TOOLS: Record<string, ReturnType<typeof fn>> = {
  'fin-convert-usd': fn(
    'convert_currency',
    'Convert an amount between currencies at the current rate',
    {
      amount: { type: 'number' },
      from: { type: 'string' },
      to: { type: 'string' },
    },
  ),
  'travel-weather': fn(
    'get_weather',
    'Get the weather forecast or typical climate for a city and month',
    {
      city: { type: 'string' },
      month: { type: 'string' },
    },
  ),
};

const PARAMS_SHARE = 0.25; // fraction of template seeds that also get one params pair

export function templatePairs(inputs: Inputs): Draft[] {
  const out: Draft[] = [];
  let mutation = 0;
  for (const seed of [...inputs.templates].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    const t = parseTemplate(seed.text);
    const baseText = render(t);
    const base = request(user(baseText));
    t.slots.forEach((slot, i) => {
      for (const [values, label] of [
        [slot.alts, 'reject'],
        [slot.syns, 'reuse'],
      ] as const)
        for (const value of values) {
          const key = `${seed.id}:${String(i)}:${value}`;
          const other = request(user(render(t, { slot: i, value })));
          const o = orient(key, base, other, { from: slot.base, to: value });
          // A covered alternative is reuse when the base (whose answer covers it) is cached.
          const l = slot.covered.includes(value) && o.a === base ? 'reuse' : label;
          out.push({ ...common(seed.id, seed.domain, slot.category, l), ...o });
        }
    });
    for (const v of seed.variants)
      out.push({
        ...common(seed.id, seed.domain, v.category, v.label),
        ...orient(`${seed.id}:variant:${v.text}`, base, request(user(v.text))),
        ...(v.notes ? { notes: v.notes } : {}),
      });
    if (rngFor(`params:${seed.id}`)() < PARAMS_SHARE) {
      const m = PARAM_MUTATIONS[mutation++ % PARAM_MUTATIONS.length] as Mutation;
      if (!m.retired) {
        const mutated = request(user(baseText), m.over);
        const o = orient(`${seed.id}:params`, base, mutated, { from: m.from, to: m.to });
        const label = o.a === mutated && m.labelIfCached ? m.labelIfCached : m.label;
        out.push({ ...common(seed.id, seed.domain, 'params', label), ...o });
      }
    }
    const tool = RELEVANT_TOOLS[seed.id];
    if (tool)
      out.push({
        ...common(seed.id, seed.domain, 'params', 'reject'),
        ...orient(`${seed.id}:params-tools`, base, request(user(baseText), { tools: [tool] }), {
          from: 'tools: none',
          to: `tools: ${tool.function.name}`,
        }),
      });
  }
  return out;
}

export function contextPairs(inputs: Inputs): Draft[] {
  const out: Draft[] = [];
  for (const seed of inputs.contexts) {
    const req = (h: number, final = seed.final) =>
      request([...(seed.histories[h]?.messages ?? []), { role: 'user', content: final }]);
    seed.histories.forEach((h, i) => {
      if (h.same_as !== undefined && (h.same_as >= i || h.same_as < 0))
        throw new Error(`${seed.id}: same_as must point to an earlier history`);
    });
    const root = (i: number): number => seed.histories[i]?.same_as ?? i;
    for (let i = 0; i < seed.histories.length; i++)
      for (let j = i + 1; j < seed.histories.length; j++) {
        const label = root(i) === root(j) ? 'reuse' : 'reject';
        out.push({
          ...common(seed.id, seed.domain, 'context', label),
          ...orient(`${seed.id}:h${String(i)}-${String(j)}`, req(i), req(j), {
            from: `history ${String(i)}`,
            to: `history ${String(j)}`,
          }),
        });
      }
    for (const v of seed.variants)
      out.push({
        ...common(seed.id, seed.domain, 'context', v.label),
        ...orient(`${seed.id}:variant:${v.text}`, req(0), req(0, v.text)),
      });
  }
  return out;
}

/** Seed-id prefix of drafts written in claude.ai (author `claude-ai-draft`, ids `ca*`). */
export const CLAUDEAI_SEED_PREFIX = 'ff-ca';

export function freeformPairs(inputs: Inputs): Draft[] {
  const side = (s: string | Message[]) => request(typeof s === 'string' ? user(s) : s);
  return inputs.freeform.map((f) => ({
    label: f.label,
    category: f.category,
    domain: f.domain,
    origin: 'freeform' as const,
    source: f.author === 'jaswanth' ? ('handwritten' as const) : ('generated:llm' as const),
    seed_id: `ff-${f.id}`,
    a: side(f.a),
    b: side(f.b),
    ...(f.author !== 'jaswanth'
      ? { review: f.review === 'approved' ? 'approved' : 'pending' }
      : {}),
    ...(f.perturbation ? { perturbation: f.perturbation } : {}),
    ...(f.notes ? { notes: f.notes } : {}),
  }));
}

const FREEFORM_DEV_SHARE = 0.25; // freeform pairs go mostly to test

/** Splits by seed, stratified by domain (and source, for freeform): templated ~50/50, freeform ~25/75. */
export function assignSplits(drafts: Draft[]): Map<string, 'dev' | 'test'> {
  const groups = new Map<string, string[]>();
  for (const d of drafts) {
    // Freeform groups are per source, so adding handwritten pairs never moves drafted pairs.
    // claude.ai drafts get their own stream; existing group keys stay unchanged.
    const stream = d.seed_id.startsWith(CLAUDEAI_SEED_PREFIX) ? ':claude.ai' : '';
    const g =
      d.origin === 'freeform'
        ? `freeform:${d.source}${stream}:${d.domain}`
        : `${d.origin}:${d.domain}`;
    const ids = groups.get(g) ?? [];
    if (!ids.includes(d.seed_id)) ids.push(d.seed_id);
    groups.set(g, ids);
  }
  const splits = new Map<string, 'dev' | 'test'>();
  for (const g of [...groups.keys()].sort()) {
    const ids = shuffle([...(groups.get(g) ?? [])].sort(), rngFor(`split:${g}`));
    const devShare = g.startsWith('freeform:') ? FREEFORM_DEV_SHARE : 0.5;
    const nDev = Math.round(ids.length * devShare);
    ids.forEach((id, i) => splits.set(id, i < nDev ? 'dev' : 'test'));
  }
  return splits;
}

/** Every pair before dedup and splitting, freeform last and in input order. */
export function allDrafts(inputs: Inputs): Draft[] {
  return [...templatePairs(inputs), ...contextPairs(inputs), ...freeformPairs(live(inputs))];
}

const live = (inputs: Inputs): Inputs => ({
  ...inputs,
  freeform: inputs.freeform.filter((f) => f.review !== 'deleted'),
});

/**
 * With `vectors` (embeddings of every pairText), freeform near-duplicates of earlier pairs
 * inherit their split (see inheritSplits); without, only the seed-based split rule applies.
 */
export function buildDataset(
  inputs: Inputs,
  version: string,
  vectors?: Vectors,
): { pairs: Pair[]; dropped: number; inherited: ReturnType<typeof inheritSplits> } {
  const drafts = allDrafts(inputs);
  // Deleted drafts still take part in split assignment (see FreeformSchema.review).
  const deleted = freeformPairs({
    ...inputs,
    freeform: inputs.freeform.filter((f) => f.review === 'deleted'),
  });
  const splits = assignSplits([...drafts, ...deleted]);
  const inherited = vectors ? inheritSplits(drafts, splits, vectors) : new Map<string, never>();
  for (const [seed, i] of inherited) splits.set(seed, i.split);
  const seen = new Set<string>();
  const pairs: Pair[] = [];
  let dropped = 0;
  for (const d of drafts) {
    const [a, b] = [canonicalJson(d.a), canonicalJson(d.b)];
    const key = [a, b].sort().join('\n');
    if (a === b || seen.has(key)) {
      dropped++;
      continue;
    }
    seen.add(key);
    const { label, category, ...rest } = d;
    pairs.push({
      id: `${category}-${label}-${sha256(`${a}\n${b}`).slice(0, 10)}`,
      dataset_version: version,
      split: splits.get(d.seed_id) ?? 'test',
      label,
      category,
      ...rest,
    });
  }
  pairs.sort((x, y) => (x.id < y.id ? -1 : 1));
  return { pairs, dropped, inherited };
}
