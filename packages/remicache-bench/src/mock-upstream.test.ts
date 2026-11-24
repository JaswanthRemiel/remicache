import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type MockUpstream, responseId, startMockUpstream } from './mock-upstream.js';
import { chatCompletion, toChatBody } from './openai-client.js';
import { req } from './helpers.test.fixtures.js';

let mock: MockUpstream;
beforeAll(async () => {
  mock = await startMockUpstream();
});
afterAll(async () => {
  await mock.close();
});

describe('mock upstream + client', () => {
  it('returns a unique response id per request, streamed or not', async () => {
    const body = toChatBody(req('Convert 5 USD to INR'), false);
    const a = await chatCompletion(mock.url, body);
    const b = await chatCompletion(mock.url, body);
    const c = await chatCompletion(mock.url, toChatBody(req('Convert 5 USD to INR'), true));
    const ids = [a, b, c].map(responseId);
    expect(ids.every((id) => id !== undefined)).toBe(true);
    expect(new Set(ids).size).toBe(3);
    expect(c).toMatch(/^\[resp:[0-9a-f]{16}\] Mock answer #3 to: Convert 5 USD to INR$/);
    expect(mock.requests()).toBe(3);
  });

  it('sends the system prompt as the first message, plus params and tools', () => {
    const body = toChatBody(
      req('hi', { params: { temperature: 0, top_p: 1 }, tools: [{ type: 'function' }] }),
      true,
    );
    expect(body).toEqual({
      model: 'model-a',
      messages: [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'hi' },
      ],
      temperature: 0,
      top_p: 1,
      tools: [{ type: 'function' }],
      stream: true,
    });
  });

  it('reports upstream errors', async () => {
    await expect(
      chatCompletion(mock.url.replace('/v1', '/nope'), { stream: false }),
    ).rejects.toThrow(/404/);
  });
});
