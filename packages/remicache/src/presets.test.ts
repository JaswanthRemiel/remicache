import { describe, expect, it } from 'vitest';
import { createChecker } from './checker.js';
import { PRESETS } from './presets.js';
import { PRESET_NAMES, type RequestShape, type Verifier } from './types.js';

const base: RequestShape = {
  model: 'm',
  system: 'You are a helpful assistant.',
  messages: [{ role: 'user', content: 'hello there' }],
  params: { temperature: 0 },
};
const yes: Verifier = {
  name: 'always-same',
  thresholds: { strict: 0, balanced: 0, lenient: 0 },
  score: () => Promise.resolve(1),
};

// Each case must be rejected by the policy gate, the context guard or a structural guard,
// under every preset, with or without a verifier that always says "same".
const MUST_REJECT: [string, RequestShape, RequestShape][] = [
  ['missing temperature', { ...base, params: {} }, base],
  ['temperature > 0', { ...base, params: { temperature: 0.7 } }, base],
  ['model change', { ...base, model: 'other' }, base],
  ['system prompt change', { ...base, system: 'Answer in one sentence.' }, base],
  ['tools change', { ...base, tools: [{ name: 'f' }] }, base],
  ['params change', { ...base, params: { temperature: 0, top_p: 0.5 } }, base],
  [
    'history change',
    {
      ...base,
      messages: [
        { role: 'user', content: 'a' },
        { role: 'assistant', content: 'b' },
        { role: 'user', content: 'hello there' },
      ],
    },
    {
      ...base,
      messages: [
        { role: 'user', content: 'x' },
        { role: 'assistant', content: 'b' },
        { role: 'user', content: 'hello there' },
      ],
    },
  ],
  [
    'number change',
    { ...base, messages: [{ role: 'user', content: '5 apples' }] },
    { ...base, messages: [{ role: 'user', content: '50 apples' }] },
  ],
];

describe('presets never relax the policy gate, the context guard or the guards', () => {
  it('preset configs hold only verifier mode and bands', () => {
    for (const p of PRESET_NAMES)
      expect(Object.keys(PRESETS[p]).sort()).toEqual(['bands', 'verifierMode']);
  });
  for (const preset of PRESET_NAMES)
    for (const verifier of [undefined, yes])
      for (const [name, incoming, cached] of MUST_REJECT)
        it(`${preset}${verifier ? ' + verifier' : ''}: rejects ${name}`, async () => {
          const d = await createChecker({ preset, ...(verifier ? { verifier } : {}) }).check({
            incoming,
            cached,
            similarity: 0.99,
          });
          expect(d.verdict).toBe('reject');
          expect(['policy', 'context', 'guards']).toContain(d.stage);
        });
});
