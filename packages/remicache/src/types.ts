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
  /** Set when the verifier ran: its name and score (higher = same question). */
  verifier?: { name: string; score: number };
  /** Non-fatal notes, e.g. a preset that wanted a verifier when none is configured. */
  warnings?: string[];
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

export type Preset = 'strict' | 'balanced' | 'lenient';
export const PRESET_NAMES: readonly Preset[] = ['strict', 'balanced', 'lenient'];

/**
 * A gray-zone verifier: compares the two final user messages directly. Implementations live
 * outside this package (e.g. @remicache/verifier), so remicache stays dependency-free.
 */
export interface Verifier {
  /** Stable description, e.g. "cross-encoder/quora-distilroberta-base@f62e7a4 (qint8_arm64)". */
  name: string;
  /** Probability-like score in [0, 1]: higher means the same question. */
  score(cached: string, incoming: string): Promise<number>;
  /** Score at or above which the questions count as the same, per preset (tuned for the model). */
  thresholds: Record<Preset, number>;
}

/** Similarity bands for the gray-zone mode. */
export interface Bands {
  /** Below this similarity: reject without calling the verifier. */
  low?: number;
  /** At or above this similarity: reuse without calling the verifier (gray mode only). */
  high?: number;
}

export interface CheckerOptions {
  /**
   * Bundles of verifier mode, bands and verifier threshold. Presets never change the policy gate,
   * the context guard or the structural guards. Explicit options override the preset.
   */
  preset?: Preset;
  /** Runs after the guards and can only turn a reuse into a reject, never the reverse. */
  verifier?: Verifier;
  /** 'gray': verifier only between the bands; 'all': on every pair that passes the guards. */
  verifierMode?: 'gray' | 'all';
  bands?: Bands;
  /** Overrides the verifier's threshold for the preset. */
  verifierThreshold?: number;
  policy?: PolicyOptions;
  /** Context guard (model, system prompt, tools, params, earlier turns). Default true. */
  context?: boolean;
  /** Structural guards on the final user message. All on by default. */
  guards?: Partial<Record<GuardName, boolean>>;
  /** Tolerate 1-edit misspellings of unknown words of 5+ letters (never numbers). Default true. */
  typoTolerance?: boolean;
  /** Reject if a check takes longer than this. Default 50 ms, or 100 ms with a verifier. */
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
  /** Similarity the cache computed between the two (used by the bands; passed through). */
  similarity?: number;
  meta?: CheckMeta;
}

export interface Checker {
  check(input: CheckInput): Promise<Decision>;
}
