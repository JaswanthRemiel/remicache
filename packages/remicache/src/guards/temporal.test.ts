import { describe } from 'vitest';
import { run } from './helpers.test-util.js';
import { temporalGuard } from './temporal.js';

describe('temporal guard', () => {
  run(temporalGuard, [
    ['weather tmrw', 'weather tomorrow', 'pass'],
    ['gold price now', 'gold price today', 'pass'], // present-time words mean the default
    ['gold price right now', 'gold price', 'pass'],
    ['meet at 5pm', 'meet at 17:00', 'pass'],
    ['meet at 5 pm', 'meet at 5pm', 'pass'],
    ['next week', 'coming week', 'pass'],
    ['last 5 years', 'past 5 years', 'pass'],
    ['good morning, how do I bake bread', 'how do I bake bread', 'pass'],
    ['may I ask a question about tax', 'can I ask a question about tax', 'pass'], // "may" as a verb
    ['weather tomorrow', 'weather today', 'reject'],
    ['before lunch', 'after lunch', 'reject'],
    ['last year', 'next year', 'reject'],
    ['on monday', 'on tuesday', 'reject'],
    ['in may', 'in june', 'reject'],
    ['meet at 5pm', 'meet at 5am', 'reject'],
    ['daily backups', 'weekly backups', 'reject'],
    ['this summer', 'this winter', 'reject'],
    ['events this week', 'events', 'reject'],
    ['inflation during 2023', 'inflation in 2023', 'pass'],
    ['the evening before the test', 'the night before the test', 'pass'],
    ['blocked earlier today', 'blocked today', 'pass'],
  ]);
});
