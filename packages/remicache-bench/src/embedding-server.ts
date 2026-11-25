// OpenAI-compatible /v1/embeddings endpoint backed by a local Embedder, so systems that need an
// embedding API (LiteLLM, OmniRoute) use the same pinned model as the reference cache.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Embedder } from './embedder.js';

export interface EmbeddingServer {
  url: string; // base URL ending in /v1
  close: () => Promise<void>;
}

export async function startEmbeddingServer(
  embedder: Embedder,
  port = 0,
  host = '127.0.0.1',
): Promise<EmbeddingServer> {
  const server = createServer((req, res) => {
    const reply = (code: number, body: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && (req.url === '/health' || req.url === '/v1/models')) {
      reply(200, { object: 'list', data: [{ id: embedder.info.model, object: 'model' }] });
      return;
    }
    if (req.method !== 'POST' || req.url !== '/v1/embeddings') {
      reply(404, { error: { message: 'not found' } });
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      void (async () => {
        let body: { input?: unknown; model?: unknown; encoding_format?: unknown };
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as typeof body;
        } catch {
          reply(400, { error: { message: 'invalid JSON' } });
          return;
        }
        const input = typeof body.input === 'string' ? [body.input] : body.input;
        if (!Array.isArray(input) || !input.every((x): x is string => typeof x === 'string')) {
          reply(400, { error: { message: 'input must be a string or an array of strings' } });
          return;
        }
        try {
          const vecs = await embedder.embed(input);
          const base64 = body.encoding_format === 'base64';
          reply(200, {
            object: 'list',
            model: typeof body.model === 'string' ? body.model : embedder.info.model,
            data: vecs.map((v, index) => ({
              object: 'embedding',
              index,
              embedding: base64
                ? Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')
                : Array.from(v),
            })),
            usage: { prompt_tokens: 0, total_tokens: 0 },
          });
        } catch (err) {
          reply(500, { error: { message: String(err) } });
        }
      })();
    });
  });
  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  const addr = server.address() as AddressInfo;
  return {
    url: `http://${host}:${String(addr.port)}/v1`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
        server.closeAllConnections();
      }),
  };
}
