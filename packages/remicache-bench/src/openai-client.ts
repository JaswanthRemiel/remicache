import type { RequestShape } from './dataset/schema.js';

/** OpenAI chat-completions body for a dataset request (system prompt becomes the first message). */
export function toChatBody(req: RequestShape, stream: boolean): Record<string, unknown> {
  return {
    model: req.model ?? 'model-a',
    messages: [
      ...(req.system !== undefined ? [{ role: 'system', content: req.system }] : []),
      ...req.messages,
    ],
    ...(req.params ?? {}),
    ...(req.tools ? { tools: req.tools } : {}),
    stream,
  };
}

interface Completion {
  choices?: { message?: { content?: unknown }; delta?: { content?: unknown } }[];
}

/** Sends a chat completion and returns the full assistant text (streamed responses are joined). */
export async function chatCompletion(
  baseUrl: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<string> {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`upstream ${String(res.status)}: ${text.slice(0, 200)}`);
  if (body.stream !== true) {
    const content = (JSON.parse(text) as Completion).choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('response has no message content');
    return content;
  }
  let out = '';
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') break;
    const delta = (JSON.parse(data) as Completion).choices?.[0]?.delta?.content;
    if (typeof delta === 'string') out += delta;
  }
  return out;
}
