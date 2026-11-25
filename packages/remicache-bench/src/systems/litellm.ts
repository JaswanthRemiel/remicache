import { resolve } from 'node:path';
import { freePort, startProcess } from '../process.js';
import { createProxySystem, postJson } from './proxy.js';
import type { SystemUnderTest } from './types.js';

const SETTLE_MS = 300; // LiteLLM writes the cache in a background task after responding

/** Starts the LiteLLM sidecar (adapters/litellm) against a running Qdrant. */
export async function startLitellm(
  upstreamUrl: string,
  embeddingsUrl: string,
  adaptersDir: string,
  qdrantUrl: string,
): Promise<{ system: (threshold: number) => SystemUnderTest; stop: () => Promise<void> }> {
  try {
    const res = await fetch(`${qdrantUrl}/readyz`);
    if (!res.ok) throw new Error(String(res.status));
  } catch (err) {
    throw new Error(
      `Qdrant is not reachable at ${qdrantUrl} (${String(err)}); see adapters/litellm/README.md`,
    );
  }
  const port = await freePort();
  const dir = resolve(adaptersDir, 'litellm');
  const proc = await startProcess(
    resolve(dir, '.venv/bin/python'),
    [
      resolve(dir, 'server.py'),
      '--port',
      String(port),
      '--upstream',
      upstreamUrl,
      '--embeddings',
      embeddingsUrl,
      '--qdrant',
      qdrantUrl,
    ],
    { healthUrl: `http://127.0.0.1:${String(port)}/health`, timeoutMs: 120_000 },
  );
  const base = `http://127.0.0.1:${String(port)}`;
  return {
    system: (threshold) =>
      createProxySystem({
        name: 'litellm',
        label: `litellm-t${threshold.toFixed(2)}`,
        config: {
          threshold,
          version: '1.110.3',
          cache: 'qdrant-semantic (SDK, Qdrant v1.20.0)',
          embedding:
            "bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002",
          key: 'all messages joined incl. system prompt; lookup scoped to same model + params',
          settle_ms_between_a_and_b: SETTLE_MS,
        },
        baseUrl: `${base}/v1`,
        settleMs: SETTLE_MS,
        reset: () => postJson(`${base}/admin/reset`, { similarity_threshold: threshold }),
      }),
    stop: () => proc.stop(),
  };
}
