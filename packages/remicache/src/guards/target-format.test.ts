import { describe } from 'vitest';
import { run } from './helpers.test-util.js';
import { targetFormatGuard } from './target-format.js';

describe('target/format guard', () => {
  run(targetFormatGuard, [
    ['in JS', 'in JavaScript', 'pass'],
    ['boil in degrees C', 'boil in degrees F', 'pass'], // units, not languages (the units guard compares them)
    ['write it in golang', 'write it in Go', 'pass'],
    ['give it as yml', 'give it as yaml', 'pass'],
    ['let us go home', 'let us head home', 'pass'], // "go" without a code context
    ['polish my essay', 'improve my essay', 'pass'], // "polish" is a verb here, not the language
    ['translate to French', 'translate to Spanish', 'reject'],
    ['write a python function', 'write a javascript function', 'reject'],
    ['in C code', 'in C++ code', 'reject'],
    ['output as JSON', 'output as CSV', 'reject'],
    ['as a table', 'as bullet points', 'reject'],
    ['explain briefly', 'explain in detail', 'reject'],
    ['reply formally', 'reply casually', 'reject'],
    ['translate this into Polish', 'translate this into German', 'reject'],
  ]);
});
