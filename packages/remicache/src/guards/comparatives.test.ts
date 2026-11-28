import { describe } from 'vitest';
import { comparativesGuard } from './comparatives.js';
import { run } from './helpers.test-util.js';

describe('comparatives guard', () => {
  run(comparativesGuard, [
    ['cheaper laptops', 'less expensive laptops', 'pass'],
    ['bigger screen', 'larger screen', 'pass'],
    ['the cheapest flight', 'the least expensive flight', 'pass'],
    ['an easier way', 'a simpler way', 'pass'],
    ['a water bottle', 'a water flask', 'pass'], // "water" is not a comparative
    ['the latest version', 'the newest version', 'pass'],
    ['cheaper laptops', 'more expensive laptops', 'reject'],
    ['the cheapest flight', 'the cheaper flight', 'reject'],
    ['the best phone', 'the worst phone', 'reject'],
    ['faster car', 'slower car', 'reject'],
    ['more sugar', 'less sugar', 'reject'],
    ['a bigger house', 'a house', 'reject'],
  ]);
});
