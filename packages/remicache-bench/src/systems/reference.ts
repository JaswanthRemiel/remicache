// The reference naive semantic cache: embed the last user message, take the nearest cached
// entry by cosine similarity, and reuse its answer if the similarity reaches the threshold.
// It deliberately ignores system prompt, model, params, tools and earlier turns, like many
// simple semantic caches. With a remicache checker (reference+remicache), the nearest entry
// above the threshold is reused only if the checker says so; otherwise the request goes upstream.
import type { Checker } from 'remicache';
import type { RequestShape } from '../dataset/schema.js';
import { type Embedder, cosine } from '../embedder.js';
import { chatCompletion, toChatBody } from '../openai-client.js';
import type { CheckerDebug, SystemUnderTest } from './types.js';

export function lastUserText(req: RequestShape): string {
  for (let i = req.messages.length - 1; i >= 0; i--) {
    const m = req.messages[i];
    if (m?.role === 'user') return m.content;
  }
  return '';
}

export function createReferenceCache(opts: {
  threshold: number;
  embedder: Embedder;
  upstreamUrl: string;
  /** Wraps the cache with a remicache checker. `name` labels the variant (e.g. an ablation). */
  checker?: { checker: Checker; name: string; config: Record<string, unknown> };
  /**
   * With a checker: how many of the nearest entries at or above the threshold to check, nearest
   * first, until one is reused (default 1: only the nearest). Crowded-cache extra (M6).
   */
  candidates?: number;
}): SystemUnderTest {
  const k = opts.candidates ?? 1;
  let entries: { vec: Float32Array; req: RequestShape; content: string }[] = [];
  const name = opts.checker?.name ?? 'reference';
  return {
    label: `${name}${k > 1 ? `-top${String(k)}` : ''}-t${opts.threshold.toFixed(2)}`,
    name,
    config: {
      threshold: opts.threshold,
      key: 'last user message',
      similarity: 'cosine',
      embedding: opts.embedder.info,
      ...(opts.checker ? { checker: opts.checker.config } : {}),
      ...(k > 1 ? { candidates: k } : {}),
    },
    reset() {
      entries = [];
      return Promise.resolve();
    },
    async send(req, { stream }) {
      const [vec] = await opts.embedder.embed([lastUserText(req)]);
      if (!vec) throw new Error('embedder returned no vector');
      const ranked = entries
        .map((e) => ({ sim: cosine(vec, e.vec), req: e.req, content: e.content }))
        .sort((x, y) => y.sim - x.sim);
      const best = ranked[0];
      let checker: CheckerDebug | undefined;
      if (best && best.sim >= opts.threshold && !opts.checker)
        return { content: best.content, debug: { similarity: best.sim, cacheHit: true } };
      // Only the nearest candidate is checked by default (see DECISIONS.md, M4 plan).
      const c = opts.checker;
      for (const cand of c ? ranked.slice(0, k) : []) {
        if (!c || cand.sim < opts.threshold) break;
        const d = await c.checker.check({
          incoming: req,
          cached: cand.req,
          similarity: cand.sim,
        });
        // Reports the decision on the reused candidate, else the last one checked.
        checker = {
          verdict: d.verdict,
          stage: d.stage,
          reasons: d.reasons.map((r) => `${r.code}: ${r.detail}`),
          latencyMs: (checker?.latencyMs ?? 0) + d.latencyMs,
        };
        if (d.verdict === 'reuse')
          return {
            content: cand.content,
            debug: { similarity: cand.sim, cacheHit: true, checker },
          };
      }
      const content = await chatCompletion(opts.upstreamUrl, toChatBody(req, stream));
      entries.push({ vec, req, content });
      return {
        content,
        debug: {
          ...(best ? { similarity: best.sim } : {}),
          cacheHit: false,
          ...(checker ? { checker } : {}),
        },
      };
    },
  };
}
