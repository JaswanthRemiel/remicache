export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface Message {
  role: Role;
  content: string;
}

/** A chat request as the checker sees it: plain data, no cache or provider internals. */
export interface RequestShape {
  messages: Message[];
  model?: string | undefined;
  system?: string | undefined;
  tools?: unknown;
  params?: { temperature?: number | undefined; [k: string]: unknown } | undefined;
}

export type Stage = 'policy' | 'context' | 'guards' | 'similarity' | 'verifier' | 'error';

export interface Reason {
  /** Machine-readable, e.g. NUMBER_MISMATCH. */
  code: string;
  /** Human-readable, e.g. "5 vs 50". */
  detail: string;
}

export interface Decision {
  verdict: 'reuse' | 'reject';
  /** The stage that rejected, or the last stage that ran when the verdict is reuse. */
  stage: Stage;
  reasons: Reason[];
  similarity?: number;
  latencyMs: number;
}

export const GUARD_NAMES = [
  'numbers',
  'units',
  'negation',
  'quantifiers',
  'comparatives',
  'direction',
  'temporal',
  'targetFormat',
  'entities',
] as const;
export type GuardName = (typeof GUARD_NAMES)[number];

export interface PolicyOptions {
  /** Reuse answers to requests with temperature > 0. Default false. */
  allowNonZeroTemperature?: boolean;
  /** Reuse answers to requests that don't set a temperature. Default false (fail closed). */
  allowMissingTemperature?: boolean;
  /** Reuse cached responses that involved tool calls. Default false. */
  allowToolCalls?: boolean;
  /** Routes whose answers are never reused (matched against `meta.route`). */
  neverCacheRoutes?: string[];
}

export interface CheckerOptions {
  policy?: PolicyOptions;
  /** Context guard (model, system prompt, tools, params, earlier turns). Default true. */
  context?: boolean;
  /** Structural guards on the final user message. All on by default. */
  guards?: Partial<Record<GuardName, boolean>>;
  /** Tolerate 1-edit misspellings of unknown words of 5+ letters (never numbers). Default true. */
  typoTolerance?: boolean;
  /** Reject if a check takes longer than this. Default 50 ms. */
  latencyBudgetMs?: number;
}

export interface CheckMeta {
  /** The route or endpoint the request belongs to, for `policy.neverCacheRoutes`. */
  route?: string;
  /** Whether the cached response contained tool calls. */
  cachedResponseHadToolCalls?: boolean;
}

export interface CheckInput {
  /** The new request. */
  incoming: RequestShape;
  /** The request whose answer is cached. */
  cached: RequestShape;
  /** Similarity the cache computed between the two, passed through to the decision. */
  similarity?: number;
  meta?: CheckMeta;
}

export interface Checker {
  check(input: CheckInput): Promise<Decision>;
}
