import { chatCompletion, toChatBody } from '../openai-client.js';
import type { SystemUnderTest } from './types.js';

/** A system reached over an OpenAI-compatible HTTP API (black box), with a way to clear its cache. */
export function createProxySystem(o: {
  name: string;
  label: string;
  config: Record<string, unknown>;
  baseUrl: string;
  reset: () => Promise<void>;
  /** Adjusts the OpenAI request body (e.g. a provider-prefixed model name or a cache namespace). */
  mapBody?: (body: Record<string, unknown>) => Record<string, unknown>;
  /** Per-request headers (called for every request). */
  headers?: () => Record<string, string>;
  settleMs?: number;
}): SystemUnderTest {
  return {
    name: o.name,
    label: o.label,
    config: o.config,
    reset: o.reset,
    ...(o.settleMs !== undefined ? { settleMs: o.settleMs } : {}),
    async send(req, { stream }) {
      const body = toChatBody(req, stream);
      const content = await chatCompletion(
        o.baseUrl,
        o.mapBody ? o.mapBody(body) : body,
        o.headers?.(),
      );
      return { content };
    },
  };
}

export async function postJson(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw new Error(`POST ${url} -> ${String(res.status)}: ${(await res.text()).slice(0, 200)}`);
}
