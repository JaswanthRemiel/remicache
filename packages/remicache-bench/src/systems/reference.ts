// The reference naive semantic cache: embed the last user message, take the nearest cached
// entry by cosine similarity, and reuse its answer if the similarity reaches the threshold.
// It deliberately ignores system prompt, model, params, tools and earlier turns, like many
// simple semantic caches.
import type { RequestShape } from '../dataset/schema.js';
import { type Embedder, cosine } from '../embedder.js';
import { chatCompletion, toChatBody } from '../openai-client.js';
import type { SystemUnderTest } from './types.js';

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
}): SystemUnderTest {
  let entries: { vec: Float32Array; content: string }[] = [];
  return {
    label: `reference-t${opts.threshold.toFixed(2)}`,
    name: 'reference',
    config: {
      threshold: opts.threshold,
      key: 'last user message',
      similarity: 'cosine',
      embedding: opts.embedder.info,
    },
    reset() {
      entries = [];
      return Promise.resolve();
    },
    async send(req, { stream }) {
      const [vec] = await opts.embedder.embed([lastUserText(req)]);
      if (!vec) throw new Error('embedder returned no vector');
      let best: { sim: number; content: string } | undefined;
      for (const e of entries) {
        const sim = cosine(vec, e.vec);
        if (!best || sim > best.sim) best = { sim, content: e.content };
      }
      if (best && best.sim >= opts.threshold)
        return { content: best.content, debug: { similarity: best.sim, cacheHit: true } };
      const content = await chatCompletion(opts.upstreamUrl, toChatBody(req, stream));
      entries.push({ vec, content });
      return { content, debug: { ...(best ? { similarity: best.sim } : {}), cacheHit: false } };
    },
  };
}
