import { describe } from 'vitest';
import { run } from './helpers.test-util.js';
import { quantifiersGuard } from './quantifiers.js';

describe('quantifiers guard', () => {
  run(quantifiersGuard, [
    ['every file', 'all files', 'pass'],
    ['are there any options', 'are there some options', 'pass'],
    ['phones under 20k', 'phones below 20k', 'pass'],
    ['5+ years experience', '5 or more years experience', 'pass'],
    ['how many people', 'what number of people', 'pass'],
    ['look under the bed', 'look below the bed', 'pass'], // prepositions, no number
    ['sleep each night', 'sleep nightly', 'pass'], // a frequency, not a quantifier
    ['weighs more than a pound', 'is heavier than a pound', 'pass'], // no number: not a bound
    ['all files', 'some files', 'reject'],
    ['at least 4 stars', 'at most 4 stars', 'reject'],
    ['phones under 20k', 'phones over 20k', 'reject'],
    ['more than 10 users', 'fewer than 10 users', 'reject'],
    ['only vegetarian dishes', 'vegetarian dishes', 'reject'],
    ['both options', 'either option', 'reject'],
    ['a few apples', 'few apples', 'reject'],
  ]);
});
