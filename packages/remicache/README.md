# remicache

**Know when it's safe to reuse an LLM answer.**

A small, local, dependency-free checker that sits inside any semantic cache. When your cache finds
a near match, `remicache` decides whether reusing the cached answer is actually safe: "Convert 5
USD to INR" and "Convert 50 USD to INR" are close in embedding space but need different answers.
It is not a cache itself.

> **Requests without a temperature are never reused by default** (`TEMPERATURE_MISSING`), and
> neither are requests with a non-zero temperature. Opt in with `policy.allowMissingTemperature`
> or `policy.allowNonZeroTemperature`.

```sh
npm install remicache
```

```ts
import { createChecker } from 'remicache';

const checker = createChecker(); // guards only; see remicache-verifier for the optional verifier
const req = (content: string) => ({
  messages: [{ role: 'user' as const, content }],
  model: 'gpt-4o-mini',
  params: { temperature: 0 },
});

const decision = await checker.check({
  incoming: req('Convert 50 USD to INR'),
  cached: req('Convert 5 USD to INR'),
});
// decision.verdict === 'reject', reasons: [{ code: 'NUMBER_MISMATCH', detail: '50 vs 5' }]
```

Reuse the cached answer only when `decision.verdict === 'reuse'`. The checker runs a policy gate
(temperature, tool calls, routes), a context guard (model, system prompt, tools, params, earlier
turns) and structural guards on the final message (numbers, units, negation, quantifiers,
comparatives, direction, time, output format, entities). It fails closed: a check over its latency
budget (50 ms by default) is rejected.

**Measured results, limitations and how they were obtained:** see the
[project README](https://github.com/JaswanthRemiel/remicache#readme). In short, on the pre-registered v0.1 test split, the checker with the
verifier at the `balanced` preset served 0 wrong answers to 194 adversarial reject pairs (95%
upper bound 1.5%) but reached only 66.7% true hits, short of the 80% target. These are adversarial
pairs, not production traffic.

Node 22+. MIT. The bundled English word list comes from the English Speller Database (ESDB,
formerly SCOWL); its notice is in `data/WORDS-LICENSE.txt`.
