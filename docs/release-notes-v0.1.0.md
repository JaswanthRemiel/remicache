# RemiCache v0.1.0

**Know when it's safe to reuse an LLM answer.** RemiCache is a small, local checker that sits inside
a semantic cache and decides whether reusing a cached answer for a new request is safe. It is not a
cache. This first release also includes RemiCache Bench, the benchmark used to measure it, and the
frozen dataset v0.1.

## Packages

| package              | install                          | what                                                                           |
| -------------------- | -------------------------------- | ------------------------------------------------------------------------------ |
| `remicache`          | `npm install remicache`          | the checker: policy gate, context guard, structural guards; no dependencies    |
| `remicache-verifier` | `npm install remicache-verifier` | optional local cross-encoder verifier (87.4 MB model, downloaded on first use) |
| `remicache-bench`    | `npm install -g remicache-bench` | the benchmark, with the dataset bundled                                        |

Node 22+. Requests without a temperature are never reused by default.

## Results, stated plainly

All numbers are from the pre-registered final runs on the v0.1 test split: 329 deliberately hard
pairs, run once after all development on dev.

- **The 80% true-hit target was not reached.** `balanced` (checker + verifier) reached at best
  **66.7% true hits (90/135) with 0 false hits out of 194** reject pairs (95% upper bound 1.5%). On
  dev it had reached 82.5%. The drop comes from structural guards that reject rewordings they weren't
  developed on, and every lost hit was a rejection, never a wrong answer.
- **Exploratory, not pre-registered:** at roughly equal true hits (67–72%), the threshold-only caches
  we tested (GPTCache 0.1.44, LiteLLM 1.110.3, OmniRoute 3.8.54 with its vector cache on) served
  46–64% of the reject pairs from cache.
- **Crowded-cache mode** (2,000 similar entries in one cache): `balanced` got 64.4% true hits and 0
  false hits at threshold 0, but **2 genuinely wrong answers** to `reuse` requests ("reverse a string
  in python" served the answer for sorting strings in reverse order). There were none at threshold
  0.80.

These are adversarial pairs, not production traffic; the rates are not production hit rates or
savings.

## Limitations

- Every pair was written by an AI assistant, and most freeform labels were AI-reviewed. One author
  ran two blind label audits (84.7% and 83.0% agreement). There are no human-written pairs yet.
- Small freeform sample (24 reject pairs in test), and the test split has now been seen.
- On x86 CPUs without AVX-512 VNNI, the verifier missed the 25 ms p99 target (28.2 ms on one runner).

Full details: README, `results/report-test.md`, `results/report-crowded-test.md`,
`docs/METHODOLOGY.md` and `docs/DECISIONS.md`. Code MIT; dataset CC BY 4.0.
