import { describe, expect, it } from 'vitest';
import { contextGuard } from './context.js';
import type { RequestShape } from './types.js';

const base: RequestShape = {
  model: 'm',
  system: 'You are a helpful assistant.',
  messages: [
    { role: 'user', content: 'Plan a trip' },
    { role: 'assistant', content: 'Where to?' },
    { role: 'user', content: 'Goa' },
  ],
  params: { temperature: 0 },
};
const code = (b: Partial<RequestShape>, a: Partial<RequestShape> = {}) =>
  contextGuard({ ...base, ...b }, { ...base, ...a })?.code;

describe('context guard', () => {
  it('only the final user message may differ', () => {
    const last = [...base.messages.slice(0, -1), { role: 'user' as const, content: 'Kerala' }];
    expect(code({ messages: last })).toBeUndefined();
  });
  it('normalizes whitespace and case in the system prompt and earlier turns', () => {
    expect(code({ system: 'You are a helpful assistant.\n' })).toBeUndefined();
    expect(code({ system: 'you are a  HELPFUL assistant.' })).toBeUndefined();
    const spaced = [{ role: 'user' as const, content: ' plan a TRIP ' }, ...base.messages.slice(1)];
    expect(code({ messages: spaced })).toBeUndefined();
  });
  it('drops explicit defaults and delivery params', () => {
    expect(code({ params: { temperature: 0, top_p: 1 } })).toBeUndefined();
    expect(code({ params: { temperature: 0, stream: true } })).toBeUndefined();
    expect(code({ params: { temperature: 0, top_p: 0.5 } })).toBe('PARAMS_MISMATCH');
  });
  it('tools compare by content, not key order', () => {
    expect(
      code(
        { tools: [{ name: 'f', args: { a: 1, b: 2 } }] },
        { tools: [{ args: { b: 2, a: 1 }, name: 'f' }] },
      ),
    ).toBeUndefined();
    expect(code({ tools: [{ name: 'f' }] })).toBe('TOOLS_MISMATCH');
  });
  it('rejects model, system prompt and history differences', () => {
    expect(code({ model: 'other' })).toBe('MODEL_MISMATCH');
    expect(code({ system: 'Answer in one short sentence.' })).toBe('SYSTEM_PROMPT_MISMATCH');
    const typo = [{ role: 'user' as const, content: 'Plan a tirp' }, ...base.messages.slice(1)];
    expect(code({ messages: typo })).toBe('HISTORY_MISMATCH'); // known limitation: no typo tolerance here
    const thanks = [
      ...base.messages.slice(0, -1),
      { role: 'user' as const, content: 'thanks' },
      { role: 'assistant' as const, content: 'ok' },
      { role: 'user' as const, content: 'Goa' },
    ];
    expect(code({ messages: thanks })).toBe('HISTORY_MISMATCH');
  });
  it('a system message inside messages counts as the system prompt', () => {
    const inline: RequestShape = {
      ...base,
      system: undefined,
      messages: [{ role: 'system', content: 'You are a helpful assistant.' }, ...base.messages],
    };
    expect(contextGuard(inline, base)).toBeUndefined();
  });
  it('rejects conversations that do not end with a user message', () => {
    expect(code({ messages: base.messages.slice(0, 2) })).toBe('NO_FINAL_USER_MESSAGE');
  });
});
