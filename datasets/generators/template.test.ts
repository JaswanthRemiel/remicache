import { describe, expect, it } from 'vitest';
import { parseTemplate, render } from './template.js';

describe('parseTemplate', () => {
  it('parses alternatives and synonyms and renders one slot at a time', () => {
    const t = parseTemplate('Convert [[number:5|50|=five]] [[unit:USD|=US dollars]] to INR');
    expect(t.slots).toEqual([
      { category: 'number', base: '5', alts: ['50'], covered: [], syns: ['five'] },
      { category: 'unit', base: 'USD', alts: [], covered: [], syns: ['US dollars'] },
    ]);
    expect(render(t)).toBe('Convert 5 USD to INR');
    expect(render(t, { slot: 0, value: '50' })).toBe('Convert 50 USD to INR');
    expect(render(t, { slot: 1, value: 'US dollars' })).toBe('Convert 5 US dollars to INR');
  });

  it('marks ">" alternatives as covered by the base answer', () => {
    const t = parseTemplate('Dedupe [[negation:while keeping|>without keeping|=and keep]] order');
    expect(t.slots[0]).toMatchObject({ alts: ['without keeping'], covered: ['without keeping'] });
    expect(render(t, { slot: 0, value: 'without keeping' })).toBe('Dedupe without keeping order');
  });

  it('leaves literal braces alone', () => {
    const t = parseTemplate('Convert {"age": [[number:31|13]]} to YAML');
    expect(render(t, { slot: 0, value: '13' })).toBe('Convert {"age": 13} to YAML');
  });

  it.each([
    ['unknown category', 'x [[colour:red|blue]]'],
    ['no alternatives', 'x [[number:5]]'],
    ['empty value', 'x [[number:5||6]]'],
    ['repeated value', 'x [[number:5|5]]'],
    ['unclosed slot', 'x [[number:5|6'],
  ])('rejects %s', (_name, text) => {
    expect(() => parseTemplate(text)).toThrow();
  });
});
