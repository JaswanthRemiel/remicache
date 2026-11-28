import { describe } from 'vitest';
import { entitiesGuard } from './entities.js';
import { run } from './helpers.test-util.js';

describe('entities guard', () => {
  run(entitiesGuard, [
    ['hotels in Bombay', 'hotels in Mumbai', 'pass'],
    ['hotels in goa', 'Hotels in Goa', 'pass'],
    ['best hotels in goa', 'top hotels in goa', 'pass'], // everyday words never count
    ['cheap laptop for students', 'inexpensive notebook for students', 'pass'],
    ['iPhone battery tips', 'iphone battery tips', 'pass'],
    ['How do I recieve money on Paytm', 'how do i receive money on paytm', 'pass'],
    ['is calangute beach crowded', 'is calangte beach crowded', 'pass'], // one typo in an unfamiliar name
    ['flights to the US', 'flights to the USA', 'pass'],
    ['tell us about it', 'tell me about it', 'pass'], // lowercase "us" is a pronoun
    ['hotels in goa', 'hotels in kerala', 'reject'],
    ['hotels in goa', 'hotels in goa near calangute', 'reject'],
    ['Apple stock price', 'Amazon stock price', 'reject'],
    ['gpt4o pricing', 'gpt4 pricing', 'reject'],
    ['translate "good morning"', 'translate "good night"', 'reject'],
    ['ppf vs fd', 'ppf vs nps', 'reject'],
  ]);
});

describe('entities guard without typo tolerance', () => {
  run(
    entitiesGuard,
    [
      ['is calangute beach crowded', 'is calangte beach crowded', 'reject'],
      ['hotels in Bombay', 'hotels in Mumbai', 'pass'],
    ],
    false,
  );
});
