import { describe, expect, it } from 'vitest';
import { startEmbeddingServer } from './embedding-server.js';
import { wordEmbedder } from './helpers.test.fixtures.js';

describe('embedding server', () => {
  it('serves OpenAI-style embeddings as floats or base64 float32, matching the embedder', async () => {
    const emb = wordEmbedder(8);
    const srv = await startEmbeddingServer(emb);
    try {
      const post = async (body: unknown) =>
        (await (
          await fetch(`${srv.url}/embeddings`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
        ).json()) as {
          data: { index: number; embedding: number[] | string }[];
        };
      const [expected] = await emb.embed(['convert 5 usd']);
      const floats = await post({ model: 'm', input: 'convert 5 usd' });
      expect(floats.data[0]?.embedding).toEqual(Array.from(expected ?? []));
      const b64 = await post({
        model: 'm',
        input: ['convert 5 usd', 'x'],
        encoding_format: 'base64',
      });
      expect(b64.data).toHaveLength(2);
      const buf = Buffer.from(b64.data[0]?.embedding as string, 'base64');
      expect(Array.from(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4))).toEqual(
        Array.from(expected ?? []),
      );
      const bad = await fetch(`${srv.url}/embeddings`, {
        method: 'POST',
        body: JSON.stringify({ input: 5 }),
      });
      expect(bad.status).toBe(400);
    } finally {
      await srv.close();
    }
  });
});
