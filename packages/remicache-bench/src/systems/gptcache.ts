import { resolve } from 'node:path';
import { freePort, type ManagedProcess, startProcess } from '../process.js';
import { createProxySystem, postJson } from './proxy.js';
import type { SystemUnderTest } from './types.js';

export const GPTCACHE_DEFAULT_THRESHOLD = 0.8; // gptcache Config.similarity_threshold default

/** Starts the GPTCache sidecar (adapters/gptcache) in front of `upstreamUrl`. */
export async function startGptcache(
  upstreamUrl: string,
  adaptersDir: string,
): Promise<{ system: (threshold: number) => SystemUnderTest; stop: () => Promise<void> }> {
  const port = await freePort();
  const dir = resolve(adaptersDir, 'gptcache');
  const proc: ManagedProcess = await startProcess(
    resolve(dir, '.venv/bin/python'),
    [resolve(dir, 'server.py'), '--port', String(port), '--upstream', upstreamUrl],
    // First start downloads the Onnx model (~50 MB) from Hugging Face.
    {
      healthUrl: `http://127.0.0.1:${String(port)}/health`,
      timeoutMs: 300_000,
      env: { TOKENIZERS_PARALLELISM: 'false' },
    },
  );
  const base = `http://127.0.0.1:${String(port)}`;
  return {
    system: (threshold) =>
      createProxySystem({
        name: 'gptcache',
        label: `gptcache-t${threshold.toFixed(2)}`,
        config: {
          threshold,
          default_threshold: threshold === GPTCACHE_DEFAULT_THRESHOLD,
          version: '0.1.44',
          setup:
            'README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter',
          key: 'last message content (pre_embedding_func=last_content, default)',
        },
        baseUrl: `${base}/v1`,
        reset: () => postJson(`${base}/admin/reset`, { similarity_threshold: threshold }),
      }),
    stop: () => proc.stop(),
  };
}
