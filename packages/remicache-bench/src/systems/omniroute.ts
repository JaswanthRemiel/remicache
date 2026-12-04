// OmniRoute 3.8.54 as a black-box gateway in front of the mock upstream. Installed separately in
// external/omniroute (see docs/DECISIONS.md). Each start uses a fresh DATA_DIR and a random
// password, binds to loopback, and is configured through OmniRoute's own management API.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { freePort, startProcess } from '../process.js';
import { createProxySystem } from './proxy.js';
import type { SystemUnderTest } from './types.js';

export const OMNIROUTE_VERSION = '3.8.54';
const PREFIX = 'mock'; // provider-node prefix: OmniRoute model ids are "<prefix>/<model>"
const SETTLE_MS = 300; // OmniRoute writes the cache asynchronously after responding

export async function startOmniroute(
  upstreamUrl: string,
  embeddingsUrl: string,
  externalDir: string,
  /** false: turn off the auto-enabled provider rate limiter (crowded-cache mode only). */
  rateLimiter = true,
): Promise<{ system: (threshold: number | null) => SystemUnderTest; stop: () => Promise<void> }> {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), 'omniroute-bench-'));
  const password = randomBytes(18).toString('hex');
  const bin = resolve(externalDir, 'omniroute/node_modules/omniroute/bin/omniroute.mjs');
  const proc = await startProcess(
    process.execPath,
    [bin, 'serve', '--port', String(port), '--no-open', '--headless'],
    {
      healthUrl: `http://127.0.0.1:${String(port)}/api/health`,
      timeoutMs: 180_000,
      env: {
        DATA_DIR: dataDir,
        PORT: String(port),
        OMNIROUTE_SERVER_HOST: '127.0.0.1',
        INITIAL_PASSWORD: password,
      },
    },
  );
  const base = `http://127.0.0.1:${String(port)}`;
  let cookie = '';
  const api = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const set = res.headers.getSetCookie();
    if (set.length > 0) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    if (!res.ok)
      throw new Error(
        `OmniRoute ${method} ${path} -> ${String(res.status)}: ${text.slice(0, 300)}`,
      );
    return text ? (JSON.parse(text) as unknown) : null;
  };
  const stop = async () => {
    await proc.stop();
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    await api('POST', '/api/auth/login', { password });
    const node = (await api('POST', '/api/provider-nodes', {
      type: 'openai-compatible',
      apiType: 'chat',
      name: PREFIX,
      prefix: PREFIX,
      baseUrl: upstreamUrl,
    })) as { node: { id: string } };
    const conn = (await api('POST', '/api/providers', {
      provider: node.node.id,
      apiKey: 'benchmark-dummy-key',
      name: `${PREFIX}-connection`,
    })) as { connection: { id: string } };
    await api('PATCH', '/api/providers', { ids: [conn.connection.id], isActive: true });
    if (!rateLimiter) {
      // The limiter (60 requests/min, 350 ms apart) is auto-enabled for API-key providers; it
      // delays upstream-bound requests only and doesn't change hit decisions (DECISIONS.md).
      await api('PATCH', '/api/resilience', { requestQueue: { autoEnableApiKeyProviders: false } });
    }
  } catch (err) {
    await stop();
    throw err;
  }

  let configured: string | undefined;
  return {
    system: (threshold) => {
      // null = OmniRoute defaults (vector cache off; its exact-match cache stays on as shipped).
      const cacheConfig =
        threshold === null
          ? { semanticCacheVectorEnabled: false }
          : {
              semanticCacheVectorEnabled: true,
              semanticCacheThreshold: threshold,
              semanticCacheEmbeddingProvider: 'openai',
              semanticCacheEmbeddingModel: 'all-MiniLM-L6-v2',
              semanticCacheEmbeddingDimension: 384,
              semanticCacheEmbeddingBaseUrl: embeddingsUrl,
              semanticCacheEmbeddingApiKey: 'benchmark-dummy-key',
            };
      let cacheKey = '';
      return createProxySystem({
        name: 'omniroute',
        label: threshold === null ? 'omniroute-default' : `omniroute-t${threshold.toFixed(2)}`,
        config: {
          version: OMNIROUTE_VERSION,
          ...(threshold === null
            ? { vector_cache: 'off (default)' }
            : {
                threshold,
                vector_cache: 'on',
                embedding:
                  'bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default',
              }),
          settle_ms_between_a_and_b: SETTLE_MS,
          rate_limiter: rateLimiter ? 'on (default)' : 'off (crowded-cache mode)',
          isolation:
            'DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per reset (vector cache): per pair in isolated mode, per repeat in crowded-cache mode',
        },
        baseUrl: `${base}/v1`,
        settleMs: SETTLE_MS,
        mapBody: (body) => ({ ...body, model: `${PREFIX}/${String(body.model)}` }),
        headers: () => ({ 'x-omniroute-cache-key': cacheKey }),
        reset: async () => {
          const wanted = JSON.stringify(cacheConfig);
          if (configured !== wanted) {
            await api('PUT', '/api/settings/cache-config', cacheConfig);
            configured = wanted;
          }
          await api('DELETE', '/api/cache');
          cacheKey = `pair-${randomBytes(8).toString('hex')}`;
        },
      });
    },
    stop,
  };
}
