import type { RequestShape } from '../dataset/schema.js';

export interface SystemResponse {
  content: string;
  /** Optional internals for analysis (never used to decide hit/miss, which is black-box). */
  debug?: { similarity?: number; cacheHit?: boolean };
}

/** A system under test: something that answers chat requests, possibly from a cache. */
export interface SystemUnderTest {
  /** Short label used in result file names, e.g. "reference-t0.85". */
  label: string;
  name: string;
  config: Record<string, unknown>;
  /**
   * Untimed pause between sending A and B, for systems that write the cache asynchronously after
   * responding (in real traffic, requests are seconds apart). Recorded in the result config.
   */
  settleMs?: number;
  /** Clears the cache (isolated mode calls this before every pair). */
  reset(): Promise<void>;
  send(req: RequestShape, opts: { stream: boolean }): Promise<SystemResponse>;
}
