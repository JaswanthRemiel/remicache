import { z } from 'zod';

export const CATEGORIES = [
  'paraphrase',
  'number',
  'unit',
  'negation',
  'entity',
  'direction',
  'comparative',
  'temporal',
  'quantifier',
  'target_format',
  'context',
  'params',
] as const;

export const DOMAINS = [
  'general',
  'coding',
  'finance',
  'health_info',
  'travel',
  'support',
  'shopping',
] as const;

export const MessageSchema = z.strictObject({
  role: z.enum(['system', 'user', 'assistant', 'tool']),
  content: z.string().min(1),
});

export const RequestSchema = z.strictObject({
  messages: z.array(MessageSchema).min(1),
  system: z.string().optional(),
  model: z.string().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  tools: z.array(z.unknown()).optional(),
});

export const PairSchema = z.strictObject({
  id: z.string().regex(/^[a-z_]+-(reuse|reject)-[0-9a-f]{10}$/),
  dataset_version: z.string().regex(/^v\d+\.\d+$/),
  split: z.enum(['dev', 'test']),
  label: z.enum(['reuse', 'reject']),
  category: z.enum(CATEGORIES),
  domain: z.enum(DOMAINS),
  // template: built from seed templates by rules. freeform: written pair by pair.
  origin: z.enum(['template', 'freeform']),
  source: z.enum(['paws', 'qqp', 'generated:rule', 'generated:llm', 'handwritten']),
  seed_id: z.string().min(1),
  a: RequestSchema,
  b: RequestSchema,
  perturbation: z.strictObject({ from: z.string(), to: z.string() }).optional(),
  review: z.enum(['pending', 'approved']).optional(),
  notes: z.string().optional(),
});

export type Message = z.infer<typeof MessageSchema>;
export type RequestShape = z.infer<typeof RequestSchema>;
export type Pair = z.infer<typeof PairSchema>;
export type Category = (typeof CATEGORIES)[number];
export type Domain = (typeof DOMAINS)[number];
