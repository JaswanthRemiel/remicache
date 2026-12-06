# DRAFT: When is it safe to reuse an LLM answer?

_Draft for the maintainer's review. Not published. Every number comes from the saved runs in
`results/`; the section references point to `results/report-test.md` and
`results/report-crowded-test.md`._

## The problem

Semantic caches save LLM calls by reusing an answer when a new prompt is "close enough" to one
they've seen. Close enough usually means embedding similarity above a threshold. The trouble is
that small changes in wording can be large changes in meaning. "Convert 5 USD to INR" and
"Convert 50 USD to INR" are almost identical to an embedding model. So are "flights from Mumbai to
Goa" and "flights from Goa to Mumbai", and "is it safe to take ibuprofen with food" and "is it
safe to take ibuprofen without food". A cache that reuses those answers is fast and wrong.

Turning the threshold up helps less than you'd hope. On our test set, the threshold-only caches we
tried served about half or more of the "must not reuse" pairs from cache, even at thresholds
that reused only about two-thirds of the pairs that were fine to reuse (an exploratory comparison;
see below).

## What we built

**RemiCache** is not a cache. It's a small checker you put inside the cache you already have: when
the cache finds a near match, RemiCache decides whether reusing the answer is safe. It has three
layers:

1. A **policy gate.** For example, requests with no temperature, or a non-zero one, are never
   reused by default.
2. A **context guard**: same model, system prompt, tools, parameters and earlier turns.
3. **Structural guards** on the final message: numbers, units, negation, quantifiers,
   comparatives, direction, time references, output format and named entities.

An optional **verifier**, a small local cross-encoder (87 MB, runs on CPU), can then turn a
"reuse" into a "reject", never the reverse.

## How we measured it

We built **RemiCache Bench** and a dataset of deliberately hard pairs. Each pair is a cached
request and a new request, labelled `reuse` (same answer is fine) or `reject` (needs a different
answer). Dataset v0.1 has 630 pairs, split by seed template into `dev` (301) and `test` (329). We
developed only on dev.

Before touching test, we wrote down the exact configurations, the headline metric and the rules
(no tuning, no discarded runs), and committed that pre-registration. We then ran test once. The
headline metric was the false hit rate at 80%, 85% and 90% true hits.

We compared against a naive reference cache and three real tools, each in its documented setup:
GPTCache 0.1.44, LiteLLM 1.110.3's semantic cache and OmniRoute 3.8.54.

## What we found

**We missed our own target.** RemiCache with the verifier at the `balanced` preset never reached
80% true hits on test, so its headline numbers read "not reached". Its best was **66.7% true hits
(90/135) with 0 false hits out of 194** reject pairs. With 194 pairs, 0 observed means the true
rate is at most about 1.5% (95% confidence).

For context, and labelled as exploratory because we chose this view after seeing the results: at
roughly the same true hit rate (67–72%), LiteLLM, GPTCache and OmniRoute served 46–64% of the
reject pairs from cache.

We also ran a **crowded-cache mode**: one cache preloaded with 2,000 entries (every test question
plus similar distractors), so a request can be answered from the _wrong_ entry. `balanced` got
64.4% true hits and 0 false hits there. But checking every wrong-entry hit by hand found **2
genuinely wrong answers** that the false hit rate doesn't count. "reverse a string in python?" and
"python reverse string??" were both served the answer to "sort a list of strings in reverse
alphabetical order". Both are the new side of pairs labelled `reuse` (their own cached partner
would have been fine), so they appear only in the wrong-entry count, not the false hit rate. At a 0.80 similarity threshold, those two disappeared.

## The dev-to-test drop

On dev, the same configuration reached 82.5% true hits. On test it reached 66.7%. That gap is the
most useful result here.

Every lost true hit on test was a **rejection**, never a wrong answer: the request just goes to the
model, as on a cache miss. The drop came almost entirely from the structural guards, in
paraphrase, temporal, output-format, unit and negation phrasings. We wrote those rules while
looking at dev, and they reject rewordings they haven't seen. This is exactly the overfitting that
holding out a test split is meant to expose, and we'd rather report it than hide it.

## Limitations

- **Adversarial pairs, not real traffic.** These rates describe hard cases, not how often they
  occur in production. They are not production hit rates or savings.
- **AI-written data.** Every pair was written by an AI assistant, and most freeform labels were
  AI-reviewed. The author ran two blind audits of the labels (84.7% and 83.0% agreement). It's one
  auditor, and there are no human-written pairs yet.
- **Small samples where it matters.** There are only 24 freeform reject pairs in test, so that 0%
  is bounded only at 11.7%.
- The test split has now been seen, so it can't be used to evaluate the next version.

## What's next

v0.2 will try to recover legitimate paraphrases without letting false hits rise. It will be judged
on a fresh test split, with an independent second auditor, human-written pairs, and replay of real
traffic with judged hits.

The code (MIT), the dataset (CC-BY-4.0), every result file and the full decision log are in the
repo. If you run a semantic cache, we'd like to hear how these cases look in your traffic.
