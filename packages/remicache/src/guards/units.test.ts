import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyze } from '../text/analyze.js';
import { UNITS } from '../text/lexicons.js';
import { run } from './helpers.test-util.js';
import { unitsGuard, unitsOf } from './units.js';

describe('units guard', () => {
  run(unitsGuard, [
    ['run 5 km', 'run 5 kilometres', 'pass'],
    ['run 5km', 'run 5 km', 'pass'],
    ['cost $20', 'cost 20 dollars', 'pass'],
    ['cost $20', 'cost 20 USD', 'pass'],
    ['₹500', '500 rupees', 'pass'],
    ['5 pounds of flour', '5 lbs of flour', 'pass'],
    ['bake at 180°C', 'bake at 180 celsius', 'pass'],
    ['weekly report', 'report every week', 'pass'], // time words without a number aren't units
    ['run 5 km', 'run 5 miles', 'reject'],
    ['cost $20', 'cost €20', 'reject'],
    ['£50 in dollars', '50 pounds in dollars', 'pass'], // pounds with a sterling context
    ['5 days', '5 weeks', 'reject'],
    ['convert to fahrenheit', 'convert to celsius', 'reject'],
    ['10 GB plan', '10 MB plan', 'reject'],
    ['speed in mph', 'speed in km/h', 'reject'],
    ['learn the C language', 'learn the c language', 'pass'], // "c" is a unit only after a number
    ['boil in degrees C', 'boil in celsius', 'pass'],
    ['how many microseconds in a second', 'how many milliseconds in a second', 'reject'],
    ['10 mcg', '10 micrograms', 'pass'],
    ['a one and a half ton AC', 'a 1.5 ton AC', 'pass'],
  ]);

  it('every unit alias maps to its canonical unit (property-based)', () => {
    const multiWordFree = [...UNITS.entries()].filter(([alias]) => !alias.includes(' '));
    fc.assert(
      fc.property(
        fc.constantFrom(...multiWordFree),
        fc.integer({ min: 1, max: 999 }),
        ([alias, canon], n) => {
          expect(unitsOf(analyze(`${String(n)} ${alias}`, { typoTolerance: true }))).toEqual([
            canon,
          ]);
        },
      ),
    );
  });
});
