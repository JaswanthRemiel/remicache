import { expect, it } from 'vitest';
import { analyze } from '../text/analyze.js';
import type { Guard } from './util.js';

/** [incoming, cached, expected] rows: 'pass' means the guard accepts, 'reject' that it fires. */
export type Row = [string, string, 'pass' | 'reject'];

export function run(guard: Guard, rows: Row[], typoTolerance = true): void {
  for (const [a, b, want] of rows)
    it(`${want}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`, () => {
      const r = guard(analyze(a, { typoTolerance }), analyze(b, { typoTolerance }), {
        typoTolerance,
      });
      expect(r ? 'reject' : 'pass', r?.detail).toBe(want);
    });
}
