import { describe } from 'vitest';
import { run } from './helpers.test-util.js';
import { negationGuard } from './negation.js';

describe('negation guard', () => {
  run(negationGuard, [
    ["I can't sleep", 'I cannot sleep', 'pass'],
    ["I can't sleep", 'I can not sleep', 'pass'],
    ['dont use recursion', "don't use recursion", 'pass'],
    ['not only fast but cheap', 'fast and cheap', 'pass'],
    ['no more than 3 items', 'at most 3 items', 'pass'], // a bound, handled by quantifiers
    ['I am not sure how to start', 'how do I start', 'pass'],
    ['should I buy it or not', 'should I buy it', 'pass'],
    ['without loops', 'without using loops', 'pass'],
    ['use recursion', "don't use recursion", 'reject'],
    ['coffee with sugar', 'coffee without sugar', 'reject'],
    ['all items except books', 'all items including books', 'reject'],
    ['is it safe', "isn't it safe", 'reject'],
    ['keep the order, not the duplicates', 'keep the duplicates, not the order', 'reject'],
    ['never refund', 'always refund', 'reject'],
    ['foods that are not safe for cats', 'foods that are unsafe for cats', 'pass'],
    ['unopened headphones', 'opened headphones', 'reject'],
    ['is it safe', 'is it risky', 'reject'],
    ['enable 2FA', 'disable 2FA', 'reject'],
    ['sort in ascending order', 'sort in descending order', 'reject'],
    ['is it safe to invest', 'should I invest', 'pass'], // an axis on one side only
    ['understand recursion', 'learn recursion', 'pass'], // "under" is not a negated word
  ]);
});
