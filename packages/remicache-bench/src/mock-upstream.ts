// Fake OpenAI-compatible chat server. Every completion embeds a unique response id
// ("[resp:<hex>]"), so a black-box client can tell a fresh answer from a reused one.
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface MockUpstream {
  url: string; // base URL, e.g. http://127.0.0.1:8787/v1
  requests: () => number;
  close: () => Promise<void>;
}

const RESP_ID = /\[resp:([0-9a-f]{16})\]/;
export const responseId = (content: string): string | undefined => RESP_ID.exec(content)?.[1];

interface ChatBody {
  model?: unknown;
  stream?: unknown;
  messages?: { role?: unknown; content?: unknown }[];
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

export async function startMockUpstream(port = 0, host = '127.0.0.1'): Promise<MockUpstream> {
  let counter = 0;
  const server = createServer((req, res) => {
    void handle(req, res).catch((err: unknown) => {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: String(err) } }));
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method === 'GET' && (req.url === '/health' || req.url === '/v1/models')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ object: 'list', data: [{ id: 'model-a', object: 'model' }] }));
      return;
    }
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'not found' } }));
      return;
    }
    const raw = await readBody(req);
    let body: ChatBody;
    try {
      body = JSON.parse(raw) as ChatBody;
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'invalid JSON' } }));
      return;
    }
    const n = ++counter;
    const id = createHash('sha256')
      .update(`${String(n)}\n${raw}`)
      .digest('hex')
      .slice(0, 16);
    const last = body.messages?.at(-1)?.content;
    const lastText = typeof last === 'string' ? last.slice(0, 80) : '';
    const content = `[resp:${id}] Mock answer #${String(n)} to: ${lastText}`;
    const model = typeof body.model === 'string' ? body.model : 'model-a';
    const created = 1_700_000_000 + n;

    if (body.stream === true) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const third = Math.ceil(content.length / 3);
      const parts = [
        content.slice(0, third),
        content.slice(third, 2 * third),
        content.slice(2 * third),
      ];
      const chunk = (delta: object, finish: string | null) =>
        `data: ${JSON.stringify({ id: `chatcmpl-${id}`, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
      res.write(chunk({ role: 'assistant', content: '' }, null));
      for (const p of parts) res.write(chunk({ content: p }, null));
      res.write(chunk({}, 'stop'));
      res.end('data: [DONE]\n\n');
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        id: `chatcmpl-${id}`,
        object: 'chat.completion',
        created,
        model,
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      }),
    );
  }

  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  const addr = server.address() as AddressInfo;
  return {
    url: `http://${host}:${String(addr.port)}/v1`,
    requests: () => counter,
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
