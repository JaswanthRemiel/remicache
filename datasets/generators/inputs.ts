import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { CATEGORIES, DOMAINS, MessageSchema } from 'remicache-bench';

export const DATASET_VERSION = 'v0.1';
export const DATASETS_DIR = fileURLToPath(new URL('..', import.meta.url));

const id = z.string().regex(/^[a-z0-9-]+$/);
const label = z.enum(['reuse', 'reject']);

export const TemplateSeedSchema = z.strictObject({
  id,
  domain: z.enum(DOMAINS),
  text: z.string().min(1),
  variants: z
    .array(
      z.strictObject({
        text: z.string().min(1),
        category: z.enum(CATEGORIES).exclude(['context', 'params']),
        label,
        notes: z.string().optional(),
      }),
    )
    .default([]),
  notes: z.string().optional(),
});

export const ContextSeedSchema = z.strictObject({
  id,
  domain: z.enum(DOMAINS),
  final: z.string().min(1),
  // Earlier turns. Different histories make reject pairs; `same_as: i` marks a history that is
  // equivalent to history i (a reuse pair).
  histories: z
    .array(
      z.strictObject({
        messages: z.array(MessageSchema).min(1),
        same_as: z.number().int().optional(),
      }),
    )
    .min(2),
  // Rewordings of the final message, paired with histories[0].
  variants: z.array(z.strictObject({ text: z.string().min(1), label })).default([]),
  notes: z.string().optional(),
});

// Freeform text, or an explicit message list (for context pairs) ending in a user message.
const freeformSide = z.union([
  z.string().min(1),
  z
    .array(MessageSchema)
    .min(1)
    .refine((m) => m.at(-1)?.role === 'user', 'must end with a user message'),
]);

export const FreeformSchema = z
  .strictObject({
    id,
    domain: z.enum(DOMAINS),
    category: z.enum(CATEGORIES).exclude(['params']),
    label,
    a: freeformSide,
    b: freeformSide,
    author: z.enum(['claude-draft', 'claude-ai-draft', 'jaswanth']),
    // 'deleted' keeps a removed draft as a placeholder in split assignment, so deleting a draft
    // never moves another pair between dev and test; it isn't built.
    review: z.enum(['pending', 'approved', 'deleted']),
    // For multi-change pairs: the main change is the category, the others are listed here.
    perturbation: z.strictObject({ from: z.string(), to: z.string() }).optional(),
    notes: z.string().optional(),
  })
  .refine(
    (f) => (f.category === 'context') === (typeof f.a !== 'string' && typeof f.b !== 'string'),
    'context pairs (and only they) give a and b as message lists',
  )
  // The id prefix keeps claude.ai drafts in their own split stream (see assignSplits).
  .refine(
    (f) => (f.author === 'claude-ai-draft') === f.id.startsWith('ca'),
    'claude.ai drafts (and only they) use ids starting with "ca"',
  );

export type TemplateSeed = z.infer<typeof TemplateSeedSchema>;
export type ContextSeed = z.infer<typeof ContextSeedSchema>;
export type FreeformPair = z.infer<typeof FreeformSchema>;

export interface Inputs {
  templates: TemplateSeed[];
  contexts: ContextSeed[];
  freeform: FreeformPair[];
}

function readArray<T>(file: string, schema: z.ZodType<T>): T[] {
  const parsed = z.array(schema).safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.success) throw new Error(`${file}: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

export function loadInputs(dir = DATASETS_DIR): Inputs {
  const tdir = join(dir, 'seeds', 'templates');
  const templates = readdirSync(tdir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .flatMap((f) => readArray(join(tdir, f), TemplateSeedSchema));
  return {
    templates,
    contexts: readArray(join(dir, 'seeds', 'context.json'), ContextSeedSchema),
    freeform: [
      ...readArray(join(dir, 'freeform', 'drafts.json'), FreeformSchema),
      ...readArray(join(dir, 'freeform', 'drafts-claudeai.json'), FreeformSchema),
      ...readArray(join(dir, 'freeform', 'handwritten.json'), FreeformSchema),
    ],
  };
}
