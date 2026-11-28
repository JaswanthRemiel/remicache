import { describe } from 'vitest';
import { directionGuard } from './direction.js';
import { run } from './helpers.test-util.js';

describe('direction guard', () => {
  run(directionGuard, [
    ['convert USD to INR', 'convert usd into inr', 'pass'],
    ['convert USD to INR', 'from USD to INR', 'pass'],
    ['how to convert usd to inr', 'usd to inr conversion', 'pass'],
    ['translate english to french', 'translate from english into french', 'pass'],
    ['difference between python and java', 'difference between java and python', 'pass'],
    ['python vs java', 'java vs python', 'pass'],
    ['usd inr rate', 'convert usd to inr', 'pass'], // only compare relations both express
    ['convert USD to INR', 'convert INR to USD', 'reject'],
    ['flights from Delhi to Mumbai', 'flights from Mumbai to Delhi', 'reject'],
    ['translate english to french', 'translate french to english', 'reject'],
    ['json to yaml', 'yaml to json', 'reject'],
    ['is python faster than java', 'is java faster than python', 'reject'],
    [
      'is the Pixel 9 better than the iPhone 16',
      'is the iPhone 16 better than the Pixel 9',
      'reject',
    ],
    ['move money from savings to current', 'move money from current to savings', 'reject'],
    ['move money to current from savings', 'move money from savings to current', 'pass'],
    ['convert a list to a tuple', 'convert a tuple to a list', 'reject'],
    ['count from 100 down to 1', 'count from 1 to 100', 'reject'],
    ['visit thailand', 'travel to thailand', 'pass'],
    ['100 celsius to fahrenheit', '100 fahrenheit to celsius', 'reject'],
  ]);
});
