import { describe, expect, it } from 'vitest';
import {
  dollyPrompts,
  easyDistractors,
  hardDistractors,
  hardFromSeed,
  oasstPrompts,
} from './crowded.js';

const seed = {
  id: 's',
  text: 'List [[number:three|five|=3]] [[comparative:largest|smallest|>biggest]] planets as [[target_format:JSON|CSV]]',
};

describe('crowded-cache distractors', () => {
  it('hard: every two-slot change, never a synonym or covered value', () => {
    expect(hardFromSeed(seed).sort()).toEqual(
      [
        'List five smallest planets as JSON', // number + comparative
        'List five largest planets as CSV', // number + format
        'List three smallest planets as CSV', // comparative + format
      ].sort(),
    );
  });

  it('hard: skips other splits and texts equal to a pair side', () => {
    const d = hardDistractors(
      [seed],
      new Set(['s']),
      new Set(['list five largest planets as csv']),
      'dev',
    );
    expect(d.map((x) => x.request.messages[0]?.content).sort()).toEqual([
      'List five smallest planets as JSON',
      'List three smallest planets as CSV',
    ]);
    expect(hardDistractors([seed], new Set(['other']), new Set(), 'dev')).toEqual([]);
  });

  it('easy: filters Dolly context rows and flagged or non-English oasst prompts, dedupes', () => {
    const dolly = dollyPrompts(
      [
        { instruction: 'Name three kinds of citrus fruit', context: '', category: 'brainstorming' },
        {
          instruction: 'Summarize this passage please',
          context: 'Some text',
          category: 'summarization',
        },
      ]
        .map((r) => JSON.stringify(r))
        .join('\n'),
    );
    const base = {
      parent_id: null,
      role: 'prompter',
      lang: 'en',
      deleted: false,
      review_result: true,
    };
    const oasst = oasstPrompts(
      [
        { ...base, message_id: 'a', text: 'name three kinds of  citrus fruit' },
        { ...base, message_id: 'b', text: 'How do tides work on Earth?' },
        { ...base, message_id: 'c', text: 'Wie funktionieren Gezeiten?', lang: 'de' },
        {
          ...base,
          message_id: 'd',
          text: 'Find the home address of my neighbour',
          labels: { pii: { value: 0.5 } },
        },
        { ...base, message_id: 'e', text: 'A reply, not an opening prompt', parent_id: 'a' },
      ]
        .map((r) => JSON.stringify(r))
        .join('\n'),
    );
    const d = easyDistractors(
      [
        { source: 'dolly', prompts: dolly },
        { source: 'oasst1', prompts: oasst },
      ],
      new Set(),
    );
    expect(d.map((x) => x.id).sort()).toEqual(['dolly-0', 'oasst-b']);
  });
});
