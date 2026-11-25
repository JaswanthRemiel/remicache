import { chatCompletion, toChatBody } from '../openai-client.js';
import type { SystemUnderTest } from './types.js';

/** A system reached over an OpenAI-compatible HTTP API (black box), with a way to clear its cache. */
export function createProxySystem(o: {
  name: string;
  label: string;
  config: Record<string, unknown>;
  baseUrl: string;
  reset: () => Promise<void>;
  /** Extra per-request body fields (e.g. a cache namespace). */
  extraBody?: () => Record<string, unknown>;
  headers?: Record<string, string>;
}): SystemUnderTest {
  return {
    name: o.name,
    label: o.label,
    config: o.config,
    reset: o.reset,
    async send(req, { stream }) {
      const content = await chatCompletion(
        o.baseUrl,
        { ...toChatBody(req, stream), ...(o.extraBody?.() ?? {}) },
        o.headers,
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
