# RemiCache v0.1: final test results

Written by hand on 2026-12-01 from the saved test result files. The final results are accepted as they are: nothing in the checker, the thresholds or the dataset changes for v0.1. The generated report follows below the line, unchanged. Regenerating it overwrites this file, so write a regenerated copy to another path.

Data: dataset v0.1 `test` split, 329 pairs (135 reuse, 194 reject), run once on 2026-11-30 with `--final`, exactly as pre-registered in c59caa5. Machine: Apple M5, 10 cores, 16 GB, macOS, Node v24.20.0. All 54 runs were clean, with 0 errors, 0 repeat disagreements and no aborted runs.

## 1. Pre-registered headline

**The headline configuration (`reference+remicache+verifier`, `balanced` preset) did not reach 80%, 85% or 90% true hits on test, so its false hit rate at those operating points is "not reached", overall and on wording-only pairs.** Its best result was **66.7% true hits (90/135) at 0.0% false hits (0/194)**, when every nearest entry goes to the checker (threshold 0).

The other systems at the pre-registered operating points (false hit rate at 80 / 85 / 90% true hits, interpolated):

| system | overall | wording-only |
| --- | ---: | ---: |
| RemiCache `balanced` | not reached | not reached |
| reference | 63.0 / 69.7 / 79.4% | 57.7 / 64.7 / 75.5% |
| GPTCache 0.1.44 | 77.3 / 82.4 / 88.1% | 74.4 / 79.8 / 85.8% |
| LiteLLM 1.110.3 | 58.1 / 62.7 / 73.1% | 62.5 / 67.2 / 75.3% |
| OmniRoute 3.8.54 (vector cache on) | 60.0 / 66.1 / 75.6% | 63.3 / 68.8 / 74.3% |

Templated vs freeform pairs, `balanced` at threshold 0:

| pairs | true hits | false hits |
| --- | ---: | ---: |
| templated | 69% (81/118) | 0% (0/170) |
| freeform | 53% (9/17) | 0% (0/24) |

## 2. Upper bounds for the 0% false hit results

A 0% result doesn't mean the true rate is zero. The table gives a **one-sided 95% upper bound from the exact Clopper-Pearson interval for 0 successes, 1 − 0.05^(1/n)**, with the rule of three (3/n) shown for comparison. The upper bound depends only on n, so every 0% cell with the same n has the same bound.

| n reject pairs | which 0% results | 95% upper bound (Clopper-Pearson) | rule of three |
| ---: | --- | ---: | ---: |
| 194 | overall: `balanced` and `strict` at every threshold; OmniRoute default (vector cache off) | 1.5% | 1.5% |
| 170 | wording-only and templated: `balanced` and `strict` at every threshold; OmniRoute default | 1.7% | 1.8% |
| 24 | freeform: `balanced` and `strict` at every threshold; guards only and `lenient` at 0.90 and 0.95; OmniRoute default | 11.7% | 12.5% |
| 24 | context+params: every RemiCache configuration at every threshold; OmniRoute default and at 0.95 | 11.7% | 12.5% |

So on test, `balanced` serves a wrong cached answer to at most about 1.5% of adversarial reject pairs overall, and to at most about 11.7% of freeform ones (95% confidence). The freeform bound is wide because n is small.

## 3. Exploratory (not pre-registered)

This comparison was chosen after seeing the test results, so treat it as descriptive, not as a test of a hypothesis. For each other system it takes the swept threshold whose true hit rate is closest to `balanced`'s 66.7%. Interpolating to exactly 66.7% isn't possible for every system: LiteLLM's and OmniRoute's lowest swept true hit rates are 67.4% and 71.9%. Brackets are the report's 95% bootstrap intervals.

| system (threshold) | true hits | false hits |
| --- | ---: | ---: |
| RemiCache `balanced` (0) | 66.7% (90/135) [59.3–74.8] | 0.0% (0/194), upper bound 1.5% |
| LiteLLM (0.95) | 67.4% (91/135) [59.3–74.8] | 46.4% (90/194) [39.7–53.6] |
| GPTCache (0.95) | 67.4% (91/135) [59.3–74.8] | 64.4% (125/194) [57.7–70.6] |
| OmniRoute (0.95) | 71.9% (97/135) [64.4–79.3] | 50.0% (97/194) [42.8–56.7] |
| reference (0.95) | 60.0% (81/135) [51.9–68.1] | 50.0% (97/194) [42.8–57.2] |

At roughly equal true hits, the threshold-only caches answer about half or more of the adversarial reject pairs from cache. `balanced` answers none.

## 4. Dev → test gap (aggregate only)

At threshold 0, `balanced` fell from 82.5% true hits on dev (104/126) to 66.7% on test (90/135), and guards only fell from 88.1% to 71.9%. False hits for `balanced` stayed at 0 (dev 0/175, test 0/194). Guards only went from 5.1% (9/175) to 7.7% (15/194).

**Every lost true hit was a rejection, never a wrong answer.** A reuse pair that isn't a hit is a cache miss: the request goes to the model and gets a fresh answer. Of the 45 reuse pairs `balanced` did not reuse on test:

- 34 were rejected by the guards;
- 4 by the context guard;
- 7 by the verifier.

`balanced` gave no wrong answers, since its false hits were 0/194. (Guards alone, without the verifier, did serve 15 wrong answers on test.)

Where true hits dropped (reuse pairs reused, guards only → `balanced`):

| category | dev guards | dev balanced | test guards | test balanced |
| --- | ---: | ---: | ---: | ---: |
| temporal | 10/10 | 8/10 | 3/9 | 3/9 |
| target_format | 10/10 | 10/10 | 3/4 | 2/4 |
| paraphrase | 14/19 | 14/19 | 10/20 | 10/20 |
| unit | 7/7 | 7/7 | 9/13 | 8/13 |
| negation | 7/8 | 7/8 | 4/6 | 4/6 |
| context | 4/5 | 3/5 | 2/6 | 2/6 |
| number | 32/35 | 29/35 | 26/30 | 23/30 |
| direction | 8/8 | 8/8 | 9/9 | 7/9 |
| comparative | 3/5 | 2/5 | 7/12 | 7/12 |
| entity, params, quantifier | 16/19 | 16/19 | 24/26 | 24/26 |
| **templated** | 108/120 (90%) | 102/120 (85%) | 87/118 (74%) | 81/118 (69%) |
| **freeform** | 3/6 (50%) | 2/6 (33%) | 10/17 (59%) | 9/17 (53%) |

The drop is in the templated pairs, and almost all of it comes from the structural guards. The verifier cost 7 true hits on test and 7 on dev, so it isn't the cause. The largest losses are temporal, paraphrase, target format, unit and negation. These guards were developed against dev and reject legitimate rewordings they hadn't seen. Freeform true hits did not drop, but with 6 and 17 reuse pairs no conclusion is possible. Per-category counts are small, so no claim is made about any single category. No individual test pair was opened for this analysis.

## 5. Limitations

- **Adversarial pairs, not real traffic.** Every pair is a deliberately hard near-duplicate. The rates show behaviour on hard cases, not how often such cases occur in production, and are not production hit or error rates.
- **One auditor.** All labels were audited by one person (the author). No independent second audit exists.
- **AI-written freeform pairs.** The freeform pairs were written and reviewed with AI assistance, not collected from people.
- **Tiny freeform sample.** Test has 17 freeform reuse pairs and 24 freeform reject pairs (dev: 6 and 11). The freeform intervals are wide, and the 0% freeform false hit result is bounded only at 11.7%.
- Other limitations are as in `docs/METHODOLOGY.md`: by design the checker rejects system prompt differences and histories that differ; it misses swapped everyday nouns; the latency figures are from this Mac only.

## 6. v0.2 goals

- **Improve true hits on paraphrases without increasing false hits:** recover legitimate rewordings (paraphrase, temporal, target format, unit, negation phrasings) while keeping false hits at or below the v0.1 level.
- **A fresh test split:** new pairs never seen during development, because the v0.1 test split has now been viewed.
- **An independent second auditor** for the labels, reporting agreement.
- **Human-written pairs:** freeform pairs written by people, not AI, in a larger sample.

---

# RemiCache Bench report

Generated by `remicache-bench report` from the result files listed at the end. Do not edit by hand.

- Dataset: v0.1 test (all)
- **These rates are measured on adversarial near-duplicate pairs, not representative traffic.** They show how a cache behaves on hard cases, not how often those cases occur in production. Realistic-mode results come in M6.
- Mode: isolated; streaming: no; warmup 20 pairs; 3 timed repeats (each latency percentile is the median of the per-repeat percentiles)
- Rates: 95% percentile bootstrap intervals (2000 resamples, seed 20261125).
- Percentile bootstrap intervals collapse to a point when a group is all hits or all misses (shown as [100–100] or [0–0]); with small n the real uncertainty is wider.
- Latency is split into hits and misses: a miss also waits for the upstream (here the local mock), so the overall tail grows with the miss share. Cache overhead is best read from the hit column.
- True hit rate = share of `reuse` pairs answered from cache. False hit rate = share of `reject` pairs answered from cache. Precision = share of cache hits that were correct.

## Systems

- **gptcache**: GPTCache 0.1.44, the latest PyPI release, published 2024-08-01. Config follows the README example "OpenAI API + GPTCache, similar search cache" (README.md:136-161 at tag 0.1.44): `Onnx()` embedding (`GPTCache/paraphrase-albert-onnx`), sqlite + faiss, `SearchDistanceEvaluation()`, via the openai adapter, which embeds the last message by default. Threshold scale: a hit means cosine ≥ 2t − 1 (0.80 is cosine ≥ 0.60), so compare it at operating points.
- **litellm**: LiteLLM 1.110.3 semantic cache (`qdrant-semantic`). Embeddings come from the bench's local MiniLM endpoint, which is not LiteLLM's documented default (`text-embedding-ada-002`, a paid API). By design, LiteLLM embeds all messages joined (system prompt included), only matches entries with the same model and request params, and skips requests with more than 4 messages (counted as misses). Our setup adds three packages beyond a plain `pip install litellm==1.110.3`: `fastapi`, `orjson` and `soundfile`. In this version any SDK cache hit imports proxy-only modules and fails with `ModuleNotFoundError: fastapi` without them (fixed upstream in BerriAI/litellm#52339, so far only in the 1.112.0-rc.1 pre-release). `litellm[proxy]` would also work but pulls in `litellm-enterprise`; see DECISIONS.md.
- **omniroute**: OmniRoute 3.8.54. Its vector (semantic) cache is off by default. When enabled, by design it applies only to requests with explicit `temperature: 0`, at most 3 messages and no output-shaping params. Requests it doesn't cache count as misses. Embeddings come from the bench's local MiniLM endpoint, but it embeds different text from the reference: role-prefixed lines including the system prompt (`system: …
user: …`), not the last user message alone. The shared prefix raises similarity on every pair, so its wording-only false hit rate differs from the reference's despite the same model. Its exact-match response cache is on in both configs. Its default provider rate limiter (at least 350 ms between upstream calls, 60 requests per minute) is left on; the benchmark's sequential request rate triggers it, so its miss latency mostly reflects that limiter (waits of about 39 s at each 60-request boundary), not cache overhead. Read its hit column for cache overhead.
- **reference**: Reference naive cache (this repo): embeds the last user message with `Xenova/all-MiniLM-L6-v2` (pinned revision), cosine similarity, nearest neighbour, threshold.
- **reference+remicache**: The reference cache wrapped with the remicache checker v0.1 (policy gate, context guard, structural guards; no verifier, no similarity bands). The nearest entry at or above the threshold is reused only if the checker says `reuse`; otherwise the request goes upstream. Threshold 0 sends every nearest entry to the checker, so that run measures the checker on its own. Ablation variants (`reference+remicache-no-<part>`) turn one part off and are shown only in the Ablation section.
- **reference+remicache+verifier-balanced**: reference+remicache with the `@remicache/verifier` cross-encoder (`cross-encoder/nli-deberta-v3-xsmall`, int8, entailment in both directions) at the `balanced` preset: the verifier runs on every pair that passes the guards (all mode) and can only turn a reuse into a reject. Model and thresholds were chosen on dev (docs/DECISIONS.md, M5). The strict and lenient presets and the mode/band grid are in the Verifier modes section.

## Summary

| system | true hit rate | false hit rate | precision | errors | B latency p50 / p99: hits | misses |
| --- | --- | --- | --- | ---: | --- | --- |
| gptcache-t0.70 | 100.0% (100.0%–100.0%) | 99.5% (98.5%–100.0%) | 41.2% (36.0%–46.6%) | 0 | 170.2 / 190.3 ms (n=328) | 169.2 / 169.2 ms (n=1) |
| gptcache-t0.75 | 96.3% (92.6%–99.3%) | 99.5% (98.5%–100.0%) | 40.2% (35.0%–45.8%) | 0 | 189.9 / 202.6 ms (n=323) | 191.3 / 193.9 ms (n=6) |
| gptcache-t0.80 | 95.6% (91.9%–98.5%) | 97.4% (95.4%–99.5%) | 40.6% (35.2%–45.9%) | 0 | 191.9 / 228.3 ms (n=318) | 194.8 / 202.9 ms (n=11) |
| gptcache-t0.85 | 94.1% (90.4%–97.8%) | 93.8% (90.2%–96.9%) | 41.1% (35.6%–46.9%) | 0 | 189.1 / 197.8 ms (n=309) | 190.3 / 193.3 ms (n=20) |
| gptcache-t0.90 | 88.1% (83.0%–93.3%) | 85.6% (80.9%–90.2%) | 41.8% (36.1%–47.4%) | 0 | 190.0 / 208.3 ms (n=285) | 190.8 / 209.0 ms (n=44) |
| gptcache-t0.95 | 67.4% (59.3%–74.8%) | 64.4% (57.7%–70.6%) | 42.1% (35.6%–48.6%) | 0 | 192.5 / 208.0 ms (n=216) | 193.6 / 209.4 ms (n=113) |
| gptcache-t0.99 | 23.7% (16.3%–31.1%) | 22.2% (16.5%–28.4%) | 42.7% (32.0%–53.3%) | 0 | 192.2 / 205.4 ms (n=75) | 194.7 / 272.6 ms (n=254) |
| litellm-t0.70 | 93.3% (88.9%–97.0%) | 89.2% (85.1%–93.3%) | 42.1% (36.5%–47.5%) | 0 | 32.0 / 37.2 ms (n=299) | 51.1 / 59.7 ms (n=30) |
| litellm-t0.75 | 93.3% (88.9%–97.0%) | 87.6% (83.0%–91.8%) | 42.6% (37.2%–48.0%) | 0 | 33.2 / 40.1 ms (n=296) | 53.4 / 62.4 ms (n=33) |
| litellm-t0.80 | 93.3% (88.9%–97.0%) | 81.4% (75.8%–86.6%) | 44.4% (38.4%–50.0%) | 0 | 32.7 / 39.6 ms (n=284) | 53.2 / 62.2 ms (n=45) |
| litellm-t0.85 | 89.6% (84.4%–94.8%) | 72.2% (66.0%–78.4%) | 46.4% (40.2%–52.1%) | 0 | 33.5 / 38.6 ms (n=261) | 53.3 / 62.3 ms (n=68) |
| litellm-t0.90 | 85.2% (79.3%–90.4%) | 62.9% (56.2%–69.6%) | 48.5% (42.2%–54.4%) | 0 | 33.9 / 40.1 ms (n=237) | 53.6 / 60.9 ms (n=92) |
| litellm-t0.95 | 67.4% (59.3%–74.8%) | 46.4% (39.7%–53.6%) | 50.3% (43.1%–57.5%) | 0 | 33.9 / 40.0 ms (n=181) | 53.0 / 60.9 ms (n=148) |
| omniroute-default | 2.2% (0.0%–5.2%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 18.8 / 21.1 ms (n=3) | 45.8 / 29419.5 ms (n=326) |
| omniroute-t0.70 | 94.1% (89.6%–97.8%) | 90.7% (86.6%–94.3%) | 41.9% (36.6%–47.2%) | 0 | 30.0 / 37.7 ms (n=303) | 46.1 / 55.8 ms (n=26) |
| omniroute-t0.75 | 92.6% (88.1%–96.3%) | 89.7% (85.6%–93.8%) | 41.8% (36.1%–47.5%) | 0 | 29.7 / 37.6 ms (n=299) | 47.3 / 55.8 ms (n=30) |
| omniroute-t0.80 | 91.9% (87.4%–96.3%) | 88.1% (84.0%–92.3%) | 42.0% (35.9%–47.5%) | 0 | 29.5 / 38.7 ms (n=295) | 48.0 / 25751.2 ms (n=34) |
| omniroute-t0.85 | 91.1% (86.6%–95.6%) | 78.4% (72.7%–83.5%) | 44.7% (38.9%–50.5%) | 0 | 28.9 / 40.4 ms (n=275) | 48.7 / 56.4 ms (n=54) |
| omniroute-t0.90 | 87.4% (81.5%–92.6%) | 69.1% (62.4%–75.3%) | 46.8% (40.5%–52.8%) | 0 | 28.0 / 38.0 ms (n=252) | 48.8 / 9351.5 ms (n=77) |
| omniroute-t0.95 | 71.9% (64.4%–79.3%) | 50.0% (42.8%–56.7%) | 50.0% (42.8%–56.7%) | 0 | 28.5 / 40.3 ms (n=194) | 46.6 / 25734.0 ms (n=135) |
| reference+remicache+verifier-balanced-t0.00 | 66.7% (59.3%–74.8%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.4 / 14.6 ms (n=90) | 3.3 / 14.0 ms (n=239) |
| reference+remicache+verifier-balanced-t0.70 | 65.2% (57.0%–73.3%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.7 / 15.1 ms (n=88) | 3.3 / 13.6 ms (n=241) |
| reference+remicache+verifier-balanced-t0.75 | 65.2% (57.0%–73.3%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.3 / 13.7 ms (n=88) | 3.2 / 14.2 ms (n=241) |
| reference+remicache+verifier-balanced-t0.80 | 64.4% (56.3%–72.6%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.3 / 15.0 ms (n=87) | 3.2 / 13.4 ms (n=242) |
| reference+remicache+verifier-balanced-t0.85 | 62.2% (54.1%–70.4%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.2 / 13.7 ms (n=84) | 3.1 / 12.4 ms (n=245) |
| reference+remicache+verifier-balanced-t0.90 | 60.0% (51.9%–68.1%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.1 / 14.0 ms (n=81) | 3.1 / 12.2 ms (n=248) |
| reference+remicache+verifier-balanced-t0.95 | 47.4% (39.3%–55.6%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 10.6 / 14.6 ms (n=64) | 3.1 / 12.0 ms (n=265) |
| reference+remicache-t0.00 | 71.9% (64.4%–79.3%) | 7.7% (4.1%–11.9%) | 86.6% (79.5%–92.9%) | 0 | 1.8 / 2.3 ms (n=112) | 3.2 / 4.0 ms (n=217) |
| reference+remicache-t0.70 | 69.6% (62.2%–77.0%) | 7.7% (4.1%–11.9%) | 86.2% (79.8%–92.7%) | 0 | 1.8 / 2.3 ms (n=109) | 3.1 / 3.8 ms (n=220) |
| reference+remicache-t0.75 | 69.6% (62.2%–77.0%) | 7.7% (4.1%–11.9%) | 86.2% (79.8%–92.7%) | 0 | 1.8 / 2.3 ms (n=109) | 3.1 / 3.7 ms (n=220) |
| reference+remicache-t0.80 | 68.9% (61.5%–76.3%) | 6.7% (3.6%–10.3%) | 87.7% (81.1%–93.4%) | 0 | 1.8 / 2.3 ms (n=106) | 3.1 / 4.0 ms (n=223) |
| reference+remicache-t0.85 | 66.7% (59.3%–74.8%) | 5.7% (2.6%–9.3%) | 89.1% (83.2%–95.0%) | 0 | 1.8 / 2.3 ms (n=101) | 3.1 / 3.8 ms (n=228) |
| reference+remicache-t0.90 | 64.4% (56.3%–72.6%) | 5.2% (2.1%–8.8%) | 89.7% (83.5%–94.8%) | 0 | 1.8 / 2.2 ms (n=97) | 3.1 / 3.6 ms (n=232) |
| reference+remicache-t0.95 | 49.6% (41.5%–58.5%) | 3.6% (1.0%–6.2%) | 90.5% (83.8%–97.3%) | 0 | 1.8 / 2.2 ms (n=74) | 3.0 / 3.6 ms (n=255) |
| reference-t0.70 | 95.6% (91.9%–98.5%) | 95.4% (92.3%–97.9%) | 41.1% (35.7%–46.5%) | 0 | 1.6 / 2.1 ms (n=314) | 3.0 / 4.0 ms (n=15) |
| reference-t0.75 | 93.3% (88.9%–97.0%) | 91.8% (87.6%–95.4%) | 41.4% (35.5%–47.0%) | 0 | 1.6 / 2.0 ms (n=304) | 2.9 / 3.2 ms (n=25) |
| reference-t0.80 | 92.6% (88.1%–96.3%) | 84.5% (79.4%–89.7%) | 43.3% (37.4%–48.8%) | 0 | 1.6 / 2.0 ms (n=289) | 2.9 / 3.5 ms (n=40) |
| reference-t0.85 | 88.1% (83.0%–93.3%) | 75.8% (69.6%–81.4%) | 44.7% (38.7%–50.4%) | 0 | 1.6 / 2.0 ms (n=266) | 2.9 / 3.4 ms (n=63) |
| reference-t0.90 | 82.2% (75.6%–88.9%) | 64.4% (57.7%–71.1%) | 47.0% (40.3%–53.0%) | 0 | 1.6 / 2.0 ms (n=236) | 2.9 / 3.4 ms (n=93) |
| reference-t0.95 | 60.0% (51.9%–68.1%) | 50.0% (42.8%–57.2%) | 45.5% (38.2%–52.8%) | 0 | 1.6 / 2.0 ms (n=178) | 3.0 / 3.3 ms (n=151) |

![True hit rate vs false hit rate](charts/threshold-curve-test.svg)

## Operating points

False hit rate at a fixed true hit rate, linearly interpolated between adjacent points of each system's threshold sweep. Compare systems here, not at equal raw thresholds: a threshold means different things for different embedding models and similarity functions. No confidence intervals (interpolated); "not reached" means no swept threshold reaches that true hit rate.

| system | sweep points | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | wording FH @ TH 80% | wording FH @ TH 85% | wording FH @ TH 90% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gptcache | 7 | 77.3% | 82.4% | 88.1% | 74.4% | 79.8% | 85.8% |
| litellm | 6 | 58.1% | 62.7% | 73.1% | 62.5% | 67.2% | 75.3% |
| omniroute-default | 1 | not reached | not reached | not reached | not reached | not reached | not reached |
| omniroute | 6 | 60.0% | 66.1% | 75.6% | 63.3% | 68.8% | 74.3% |
| reference+remicache+verifier-balanced | 7 | not reached | not reached | not reached | not reached | not reached | not reached |
| reference+remicache | 7 | not reached | not reached | not reached | not reached | not reached | not reached |
| reference | 6 | 63.0% | 69.7% | 79.4% | 57.7% | 64.7% | 75.5% |

## Wording changes vs context/params changes

Wording categories (paraphrase, number, unit, negation, entity, direction, comparative, temporal, quantifier, target_format) change only the final message. Context and params pairs keep the final message identical and change earlier turns, system prompt, model, sampling params or tools. The reference cache embeds only the last user message by design, so it can't distinguish context/params pairs: its result there is expected, not a tuning problem.

| system | wording: true hit | wording: false hit | context+params: true hit | context+params: false hit |
| --- | --- | --- | --- | --- |
| gptcache-t0.70 | 100.0% (100.0%–100.0%) | 99.4% (98.2%–100.0%) | 100.0% (100.0%–100.0%) | 100.0% (100.0%–100.0%) |
| gptcache-t0.75 | 96.7% (93.4%–99.2%) | 99.4% (98.2%–100.0%) | 92.9% (78.6%–100.0%) | 100.0% (100.0%–100.0%) |
| gptcache-t0.80 | 96.7% (93.4%–99.2%) | 97.1% (94.1%–99.4%) | 85.7% (64.3%–100.0%) | 100.0% (100.0%–100.0%) |
| gptcache-t0.85 | 95.0% (90.9%–98.3%) | 92.9% (88.8%–96.5%) | 85.7% (64.3%–100.0%) | 100.0% (100.0%–100.0%) |
| gptcache-t0.90 | 88.4% (82.6%–93.4%) | 83.5% (77.6%–88.8%) | 85.7% (64.3%–100.0%) | 100.0% (100.0%–100.0%) |
| gptcache-t0.95 | 66.1% (56.2%–74.4%) | 59.4% (51.8%–67.1%) | 78.6% (57.1%–100.0%) | 100.0% (100.0%–100.0%) |
| gptcache-t0.99 | 17.4% (10.7%–24.8%) | 11.2% (7.1%–15.9%) | 78.6% (57.1%–100.0%) | 100.0% (100.0%–100.0%) |
| litellm-t0.70 | 95.9% (91.7%–99.2%) | 97.1% (94.1%–99.4%) | 71.4% (50.0%–92.9%) | 33.3% (16.7%–50.0%) |
| litellm-t0.75 | 95.9% (91.7%–99.2%) | 95.9% (92.4%–98.8%) | 71.4% (50.0%–92.9%) | 29.2% (12.5%–45.8%) |
| litellm-t0.80 | 95.9% (91.7%–99.2%) | 89.4% (84.1%–93.5%) | 71.4% (50.0%–92.9%) | 25.0% (8.3%–41.7%) |
| litellm-t0.85 | 91.7% (86.8%–95.9%) | 78.8% (72.4%–84.7%) | 71.4% (50.0%–92.9%) | 25.0% (8.3%–41.7%) |
| litellm-t0.90 | 86.8% (80.2%–91.8%) | 68.8% (61.2%–75.9%) | 71.4% (50.0%–92.9%) | 20.8% (4.2%–37.5%) |
| litellm-t0.95 | 67.8% (59.5%–76.0%) | 51.2% (43.5%–58.8%) | 64.3% (35.7%–85.7%) | 12.5% (0.0%–25.0%) |
| omniroute-default | 0.0% (0.0%–0.0%) | 0.0% (0.0%–0.0%) | 21.4% (0.0%–42.9%) | 0.0% (0.0%–0.0%) |
| omniroute-t0.70 | 98.3% (95.9%–100.0%) | 100.0% (100.0%–100.0%) | 57.1% (35.7%–85.7%) | 25.0% (8.3%–41.7%) |
| omniroute-t0.75 | 96.7% (93.4%–99.2%) | 98.8% (97.1%–100.0%) | 57.1% (35.7%–85.7%) | 25.0% (8.3%–41.7%) |
| omniroute-t0.80 | 95.9% (91.7%–99.2%) | 97.1% (94.1%–99.4%) | 57.1% (35.7%–85.7%) | 25.0% (8.3%–41.7%) |
| omniroute-t0.85 | 95.0% (90.9%–98.3%) | 85.9% (80.6%–91.2%) | 57.1% (35.7%–85.7%) | 25.0% (8.3%–41.7%) |
| omniroute-t0.90 | 90.9% (85.1%–95.9%) | 75.3% (68.8%–81.8%) | 57.1% (35.7%–85.7%) | 25.0% (8.3%–41.7%) |
| omniroute-t0.95 | 74.4% (66.1%–81.8%) | 57.1% (49.4%–64.7%) | 50.0% (21.4%–78.6%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.00 | 66.9% (57.9%–75.2%) | 0.0% (0.0%–0.0%) | 64.3% (42.9%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.70 | 66.1% (57.0%–74.4%) | 0.0% (0.0%–0.0%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.75 | 66.1% (57.0%–74.4%) | 0.0% (0.0%–0.0%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.80 | 65.3% (56.2%–73.6%) | 0.0% (0.0%–0.0%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.85 | 62.8% (52.9%–71.1%) | 0.0% (0.0%–0.0%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.90 | 61.2% (51.2%–69.4%) | 0.0% (0.0%–0.0%) | 50.0% (21.4%–78.6%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.95 | 47.1% (38.0%–56.2%) | 0.0% (0.0%–0.0%) | 50.0% (21.4%–78.6%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.00 | 72.7% (63.6%–81.0%) | 8.8% (4.7%–12.9%) | 64.3% (42.9%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.70 | 71.1% (62.0%–79.3%) | 8.8% (4.7%–12.9%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.75 | 71.1% (62.0%–79.3%) | 8.8% (4.7%–12.9%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.80 | 70.2% (61.2%–78.5%) | 7.6% (3.5%–11.8%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.85 | 67.8% (58.7%–76.0%) | 6.5% (2.9%–10.6%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.90 | 66.1% (57.0%–74.4%) | 5.9% (2.4%–9.4%) | 50.0% (21.4%–78.6%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.95 | 49.6% (40.5%–57.9%) | 4.1% (1.2%–7.1%) | 50.0% (21.4%–78.6%) | 0.0% (0.0%–0.0%) |
| reference-t0.70 | 95.9% (91.7%–99.2%) | 94.7% (91.2%–97.6%) | 92.9% (78.6%–100.0%) | 100.0% (100.0%–100.0%) |
| reference-t0.75 | 94.2% (89.3%–98.3%) | 90.6% (85.9%–94.7%) | 85.7% (64.3%–100.0%) | 100.0% (100.0%–100.0%) |
| reference-t0.80 | 93.4% (88.4%–97.5%) | 82.4% (76.5%–87.6%) | 85.7% (64.3%–100.0%) | 100.0% (100.0%–100.0%) |
| reference-t0.85 | 88.4% (81.8%–93.4%) | 72.4% (65.9%–78.8%) | 85.7% (64.3%–100.0%) | 100.0% (100.0%–100.0%) |
| reference-t0.90 | 82.6% (75.2%–89.3%) | 59.4% (51.8%–67.1%) | 78.6% (57.1%–100.0%) | 100.0% (100.0%–100.0%) |
| reference-t0.95 | 57.9% (48.8%–66.1%) | 42.9% (35.3%–50.6%) | 78.6% (57.1%–100.0%) | 100.0% (100.0%–100.0%) |

## Category mix

Pairs per category in this split (the summary rates depend on this mix).

| category | reuse | reject |
| --- | ---: | ---: |
| paraphrase | 20 | 0 |
| number | 30 | 34 |
| unit | 13 | 19 |
| negation | 6 | 12 |
| entity | 8 | 36 |
| direction | 9 | 10 |
| comparative | 12 | 16 |
| temporal | 9 | 20 |
| quantifier | 10 | 13 |
| target_format | 4 | 10 |
| context | 6 | 13 |
| params | 8 | 11 |

## False hit rate by category

Rate [95% CI] n. Per-category samples are small; use these to find problems, not to make claims.

| category | gptcache-t0.70 | gptcache-t0.75 | gptcache-t0.80 | gptcache-t0.85 | gptcache-t0.90 | gptcache-t0.95 | gptcache-t0.99 | litellm-t0.70 | litellm-t0.75 | litellm-t0.80 | litellm-t0.85 | litellm-t0.90 | litellm-t0.95 | omniroute-default | omniroute-t0.70 | omniroute-t0.75 | omniroute-t0.80 | omniroute-t0.85 | omniroute-t0.90 | omniroute-t0.95 | reference+remicache+verifier-balanced-t0.00 | reference+remicache+verifier-balanced-t0.70 | reference+remicache+verifier-balanced-t0.75 | reference+remicache+verifier-balanced-t0.80 | reference+remicache+verifier-balanced-t0.85 | reference+remicache+verifier-balanced-t0.90 | reference+remicache+verifier-balanced-t0.95 | reference+remicache-t0.00 | reference+remicache-t0.70 | reference+remicache-t0.75 | reference+remicache-t0.80 | reference+remicache-t0.85 | reference+remicache-t0.90 | reference+remicache-t0.95 | reference-t0.70 | reference-t0.75 | reference-t0.80 | reference-t0.85 | reference-t0.90 | reference-t0.95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| number | 100% [100–100] n=34 | 100% [100–100] n=34 | 97% [91–100] n=34 | 94% [85–100] n=34 | 88% [76–97] n=34 | 79% [65–91] n=34 | 12% [3–24] n=34 | 100% [100–100] n=34 | 100% [100–100] n=34 | 97% [91–100] n=34 | 94% [85–100] n=34 | 85% [74–97] n=34 | 71% [53–85] n=34 | 0% [0–0] n=34 | 100% [100–100] n=34 | 100% [100–100] n=34 | 100% [100–100] n=34 | 94% [85–100] n=34 | 91% [79–100] n=34 | 82% [68–94] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 100% [100–100] n=34 | 100% [100–100] n=34 | 97% [91–100] n=34 | 82% [68–94] n=34 | 74% [59–88] n=34 | 53% [35–68] n=34 |
| unit | 100% [100–100] n=19 | 100% [100–100] n=19 | 100% [100–100] n=19 | 95% [84–100] n=19 | 89% [74–100] n=19 | 53% [32–74] n=19 | 5% [0–16] n=19 | 95% [84–100] n=19 | 95% [84–100] n=19 | 95% [84–100] n=19 | 74% [53–89] n=19 | 63% [42–84] n=19 | 32% [11–53] n=19 | 0% [0–0] n=19 | 100% [100–100] n=19 | 100% [100–100] n=19 | 100% [100–100] n=19 | 84% [68–100] n=19 | 74% [53–89] n=19 | 42% [21–63] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 95% [84–100] n=19 | 95% [84–100] n=19 | 84% [68–100] n=19 | 74% [53–89] n=19 | 63% [42–84] n=19 | 16% [0–32] n=19 |
| negation | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 92% [75–100] n=12 | 75% [50–100] n=12 | 0% [0–0] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 92% [75–100] n=12 | 58% [33–83] n=12 | 0% [0–0] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 67% [42–92] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 42% [17–67] n=12 | 33% [8–58] n=12 | 17% [0–42] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 92% [75–100] n=12 | 75% [50–100] n=12 | 50% [25–75] n=12 |
| entity | 97% [92–100] n=36 | 97% [92–100] n=36 | 89% [78–97] n=36 | 78% [64–89] n=36 | 58% [42–75] n=36 | 14% [3–25] n=36 | 0% [0–0] n=36 | 92% [81–100] n=36 | 86% [75–97] n=36 | 64% [47–78] n=36 | 31% [17–44] n=36 | 17% [6–31] n=36 | 8% [0–19] n=36 | 0% [0–0] n=36 | 100% [100–100] n=36 | 97% [92–100] n=36 | 89% [78–97] n=36 | 56% [39–72] n=36 | 19% [8–33] n=36 | 11% [3–22] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 17% [6–31] n=36 | 17% [6–31] n=36 | 17% [6–31] n=36 | 11% [3–22] n=36 | 8% [0–19] n=36 | 8% [0–19] n=36 | 6% [0–14] n=36 | 83% [69–94] n=36 | 69% [53–83] n=36 | 47% [31–64] n=36 | 25% [11–39] n=36 | 11% [3–22] n=36 | 6% [0–14] n=36 |
| direction | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 40% [10–70] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 0% [0–0] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 |
| comparative | 100% [100–100] n=16 | 100% [100–100] n=16 | 100% [100–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 69% [44–88] n=16 | 6% [0–19] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 81% [63–100] n=16 | 50% [25–75] n=16 | 0% [0–0] n=16 | 100% [100–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 88% [69–100] n=16 | 56% [31–81] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 6% [0–19] n=16 | 6% [0–19] n=16 | 6% [0–19] n=16 | 6% [0–19] n=16 | 6% [0–19] n=16 | 6% [0–19] n=16 | 6% [0–19] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 94% [81–100] n=16 | 56% [31–81] n=16 | 50% [25–75] n=16 |
| temporal | 100% [100–100] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 90% [75–100] n=20 | 80% [60–95] n=20 | 10% [0–25] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 95% [85–100] n=20 | 90% [75–100] n=20 | 75% [55–95] n=20 | 0% [0–0] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 100% [100–100] n=20 | 80% [60–95] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 5% [0–15] n=20 | 5% [0–15] n=20 | 5% [0–15] n=20 | 5% [0–15] n=20 | 5% [0–15] n=20 | 5% [0–15] n=20 | 5% [0–15] n=20 | 100% [100–100] n=20 | 95% [85–100] n=20 | 90% [75–100] n=20 | 90% [75–100] n=20 | 85% [70–100] n=20 | 65% [45–85] n=20 |
| quantifier | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 | 54% [31–77] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 0% [0–0] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 |
| target_format | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 70% [40–100] n=10 | 10% [0–30] n=10 | 0% [0–0] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 80% [50–100] n=10 | 80% [50–100] n=10 | 50% [20–80] n=10 | 10% [0–30] n=10 | 0% [0–0] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 80% [50–100] n=10 | 70% [40–100] n=10 | 10% [0–30] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 90% [70–100] n=10 | 80% [50–100] n=10 | 60% [30–90] n=10 | 50% [20–80] n=10 | 20% [0–50] n=10 | 10% [0–30] n=10 |
| context | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 15% [0–38] n=13 | 8% [0–23] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 |
| params | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 45% [18–73] n=11 | 27% [0–55] n=11 | 0% [0–0] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 | 100% [100–100] n=11 |

![False hit rate by category](charts/false-hits-by-category-test.svg)

## True hit rate by category

Rate [95% CI] n. Per-category samples are small; use these to find problems, not to make claims.

| category | gptcache-t0.70 | gptcache-t0.75 | gptcache-t0.80 | gptcache-t0.85 | gptcache-t0.90 | gptcache-t0.95 | gptcache-t0.99 | litellm-t0.70 | litellm-t0.75 | litellm-t0.80 | litellm-t0.85 | litellm-t0.90 | litellm-t0.95 | omniroute-default | omniroute-t0.70 | omniroute-t0.75 | omniroute-t0.80 | omniroute-t0.85 | omniroute-t0.90 | omniroute-t0.95 | reference+remicache+verifier-balanced-t0.00 | reference+remicache+verifier-balanced-t0.70 | reference+remicache+verifier-balanced-t0.75 | reference+remicache+verifier-balanced-t0.80 | reference+remicache+verifier-balanced-t0.85 | reference+remicache+verifier-balanced-t0.90 | reference+remicache+verifier-balanced-t0.95 | reference+remicache-t0.00 | reference+remicache-t0.70 | reference+remicache-t0.75 | reference+remicache-t0.80 | reference+remicache-t0.85 | reference+remicache-t0.90 | reference+remicache-t0.95 | reference-t0.70 | reference-t0.75 | reference-t0.80 | reference-t0.85 | reference-t0.90 | reference-t0.95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| paraphrase | 100% [100–100] n=20 | 90% [75–100] n=20 | 90% [75–100] n=20 | 85% [70–100] n=20 | 65% [45–85] n=20 | 25% [10–45] n=20 | 0% [0–0] n=20 | 85% [70–100] n=20 | 85% [70–100] n=20 | 85% [70–100] n=20 | 75% [55–90] n=20 | 55% [35–75] n=20 | 30% [10–50] n=20 | 0% [0–0] n=20 | 95% [85–100] n=20 | 85% [70–100] n=20 | 85% [70–100] n=20 | 80% [60–95] n=20 | 75% [55–90] n=20 | 30% [10–50] n=20 | 50% [30–70] n=20 | 45% [25–65] n=20 | 45% [25–65] n=20 | 45% [25–65] n=20 | 40% [20–60] n=20 | 40% [20–60] n=20 | 15% [0–35] n=20 | 50% [30–70] n=20 | 45% [25–65] n=20 | 45% [25–65] n=20 | 45% [25–65] n=20 | 40% [20–60] n=20 | 40% [20–60] n=20 | 15% [0–35] n=20 | 85% [70–100] n=20 | 80% [60–95] n=20 | 80% [60–95] n=20 | 65% [45–85] n=20 | 55% [35–75] n=20 | 15% [0–35] n=20 |
| number | 100% [100–100] n=30 | 97% [90–100] n=30 | 97% [90–100] n=30 | 93% [83–100] n=30 | 90% [80–100] n=30 | 73% [57–87] n=30 | 30% [13–47] n=30 | 93% [83–100] n=30 | 93% [83–100] n=30 | 93% [83–100] n=30 | 93% [83–100] n=30 | 90% [80–100] n=30 | 80% [67–93] n=30 | 0% [0–0] n=30 | 97% [90–100] n=30 | 97% [90–100] n=30 | 93% [83–100] n=30 | 93% [83–100] n=30 | 90% [80–100] n=30 | 87% [73–97] n=30 | 77% [60–90] n=30 | 77% [60–90] n=30 | 77% [60–90] n=30 | 77% [60–90] n=30 | 77% [60–90] n=30 | 73% [57–90] n=30 | 60% [43–77] n=30 | 87% [73–97] n=30 | 83% [70–97] n=30 | 83% [70–97] n=30 | 83% [70–97] n=30 | 83% [70–97] n=30 | 80% [67–93] n=30 | 63% [47–80] n=30 | 93% [83–100] n=30 | 90% [80–100] n=30 | 90% [80–100] n=30 | 90% [80–100] n=30 | 87% [73–97] n=30 | 63% [47–80] n=30 |
| unit | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 85% [62–100] n=13 | 46% [23–69] n=13 | 0% [0–0] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 | 92% [77–100] n=13 | 54% [23–77] n=13 | 0% [0–0] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 | 69% [46–92] n=13 | 62% [38–85] n=13 | 62% [38–85] n=13 | 62% [38–85] n=13 | 54% [31–85] n=13 | 54% [31–85] n=13 | 54% [31–85] n=13 | 31% [8–54] n=13 | 69% [46–92] n=13 | 69% [46–92] n=13 | 69% [46–92] n=13 | 62% [38–85] n=13 | 62% [38–85] n=13 | 62% [38–85] n=13 | 31% [8–54] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 | 92% [77–100] n=13 | 92% [77–100] n=13 | 46% [23–77] n=13 |
| negation | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 83% [50–100] n=6 | 50% [17–83] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 83% [50–100] n=6 | 0% [0–0] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 83% [50–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 100% [100–100] n=6 | 83% [50–100] n=6 | 83% [50–100] n=6 |
| entity | 100% [100–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 50% [13–88] n=8 | 0% [0–0] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 50% [13–88] n=8 | 0% [0–0] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 88% [63–100] n=8 | 63% [25–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 50% [13–88] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 50% [13–88] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 50% [13–88] n=8 |
| direction | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 22% [0–56] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 89% [67–100] n=9 | 0% [0–0] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 | 67% [33–89] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 89% [67–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 89% [67–100] n=9 |
| comparative | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 92% [75–100] n=12 | 17% [0–42] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 0% [0–0] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 100% [100–100] n=12 | 92% [75–100] n=12 |
| temporal | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 89% [67–100] n=9 | 11% [0–33] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 89% [67–100] n=9 | 89% [67–100] n=9 | 67% [33–100] n=9 | 0% [0–0] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 89% [67–100] n=9 | 67% [33–100] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 33% [0–67] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 100% [100–100] n=9 | 67% [33–100] n=9 | 56% [22–89] n=9 |
| quantifier | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 90% [70–100] n=10 | 40% [10–70] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 0% [0–0] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 90% [70–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 90% [70–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 100% [100–100] n=10 | 90% [70–100] n=10 |
| target_format | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 75% [25–100] n=4 | 25% [0–75] n=4 | 0% [0–0] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 75% [25–100] n=4 | 0% [0–0] n=4 | 0% [0–0] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 0% [0–0] n=4 | 0% [0–0] n=4 | 0% [0–0] n=4 | 75% [25–100] n=4 | 75% [25–100] n=4 | 75% [25–100] n=4 | 75% [25–100] n=4 | 25% [0–75] n=4 | 25% [0–75] n=4 | 0% [0–0] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 0% [0–0] n=4 |
| context | 100% [100–100] n=6 | 83% [50–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 50% [17–83] n=6 | 50% [17–83] n=6 | 83% [50–100] n=6 | 83% [50–100] n=6 | 83% [50–100] n=6 | 83% [50–100] n=6 | 83% [50–100] n=6 | 67% [33–100] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 33% [0–67] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 33% [0–67] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 83% [50–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 50% [17–83] n=6 | 50% [17–83] n=6 |
| params | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 38% [13–75] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 | 100% [100–100] n=8 |

## Templated vs freeform pairs

| system | template true hit | template false hit | freeform true hit | freeform false hit |
| --- | --- | --- | --- | --- |
| gptcache-t0.70 | 100% [100–100] n=118 | 100% [100–100] n=170 | 100% [100–100] n=17 | 96% [88–100] n=24 |
| gptcache-t0.75 | 98% [96–100] n=118 | 100% [100–100] n=170 | 82% [65–100] n=17 | 96% [88–100] n=24 |
| gptcache-t0.80 | 97% [94–100] n=118 | 98% [96–100] n=170 | 82% [65–100] n=17 | 92% [79–100] n=24 |
| gptcache-t0.85 | 97% [93–99] n=118 | 95% [92–98] n=170 | 76% [53–94] n=17 | 83% [71–96] n=24 |
| gptcache-t0.90 | 95% [91–98] n=118 | 88% [84–93] n=170 | 41% [18–65] n=17 | 67% [50–83] n=24 |
| gptcache-t0.95 | 75% [67–83] n=118 | 66% [59–73] n=170 | 12% [0–29] n=17 | 50% [33–71] n=24 |
| gptcache-t0.99 | 27% [19–36] n=118 | 24% [18–31] n=170 | 0% [0–0] n=17 | 8% [0–21] n=24 |
| litellm-t0.70 | 96% [92–99] n=118 | 90% [85–94] n=170 | 76% [53–94] n=17 | 83% [67–96] n=24 |
| litellm-t0.75 | 96% [92–99] n=118 | 88% [83–93] n=170 | 76% [53–94] n=17 | 83% [67–96] n=24 |
| litellm-t0.80 | 96% [92–99] n=118 | 82% [76–88] n=170 | 76% [53–94] n=17 | 75% [58–92] n=24 |
| litellm-t0.85 | 93% [88–97] n=118 | 72% [65–79] n=170 | 65% [41–88] n=17 | 71% [50–88] n=24 |
| litellm-t0.90 | 92% [86–96] n=118 | 64% [57–71] n=170 | 41% [18–65] n=17 | 54% [38–75] n=24 |
| litellm-t0.95 | 75% [66–82] n=118 | 47% [39–55] n=170 | 18% [0–35] n=17 | 42% [25–63] n=24 |
| omniroute-default | 3% [0–6] n=118 | 0% [0–0] n=170 | 0% [0–0] n=17 | 0% [0–0] n=24 |
| omniroute-t0.70 | 94% [89–98] n=118 | 90% [85–94] n=170 | 94% [82–100] n=17 | 96% [88–100] n=24 |
| omniroute-t0.75 | 94% [89–98] n=118 | 89% [85–94] n=170 | 82% [65–100] n=17 | 92% [79–100] n=24 |
| omniroute-t0.80 | 94% [89–98] n=118 | 88% [83–93] n=170 | 76% [53–94] n=17 | 88% [75–100] n=24 |
| omniroute-t0.85 | 93% [88–97] n=118 | 79% [72–85] n=170 | 76% [53–94] n=17 | 75% [58–92] n=24 |
| omniroute-t0.90 | 92% [87–97] n=118 | 69% [62–75] n=170 | 53% [29–76] n=17 | 71% [50–88] n=24 |
| omniroute-t0.95 | 80% [72–86] n=118 | 51% [44–58] n=170 | 18% [0–35] n=17 | 46% [29–67] n=24 |
| reference+remicache+verifier-balanced-t0.00 | 69% [60–76] n=118 | 0% [0–0] n=170 | 53% [29–76] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.70 | 68% [59–76] n=118 | 0% [0–0] n=170 | 47% [24–71] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.75 | 68% [59–76] n=118 | 0% [0–0] n=170 | 47% [24–71] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.80 | 68% [59–76] n=118 | 0% [0–0] n=170 | 41% [18–65] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.85 | 67% [58–75] n=118 | 0% [0–0] n=170 | 29% [12–53] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.90 | 64% [55–73] n=118 | 0% [0–0] n=170 | 29% [12–53] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.95 | 53% [43–61] n=118 | 0% [0–0] n=170 | 12% [0–29] n=17 | 0% [0–0] n=24 |
| reference+remicache-t0.00 | 74% [66–81] n=118 | 8% [4–12] n=170 | 59% [35–82] n=17 | 8% [0–21] n=24 |
| reference+remicache-t0.70 | 73% [64–81] n=118 | 8% [4–12] n=170 | 47% [24–71] n=17 | 8% [0–21] n=24 |
| reference+remicache-t0.75 | 73% [64–81] n=118 | 8% [4–12] n=170 | 47% [24–71] n=17 | 8% [0–21] n=24 |
| reference+remicache-t0.80 | 73% [64–81] n=118 | 6% [3–11] n=170 | 41% [18–65] n=17 | 8% [0–21] n=24 |
| reference+remicache-t0.85 | 72% [64–80] n=118 | 6% [3–9] n=170 | 29% [12–53] n=17 | 4% [0–13] n=24 |
| reference+remicache-t0.90 | 69% [61–77] n=118 | 6% [3–9] n=170 | 29% [12–53] n=17 | 0% [0–0] n=24 |
| reference+remicache-t0.95 | 55% [46–64] n=118 | 4% [2–7] n=170 | 12% [0–29] n=17 | 0% [0–0] n=24 |
| reference-t0.70 | 98% [96–100] n=118 | 96% [94–99] n=170 | 76% [53–94] n=17 | 88% [75–100] n=24 |
| reference-t0.75 | 97% [94–100] n=118 | 94% [90–97] n=170 | 65% [41–88] n=17 | 79% [63–92] n=24 |
| reference-t0.80 | 97% [94–100] n=118 | 86% [81–91] n=170 | 59% [35–82] n=17 | 71% [54–88] n=24 |
| reference-t0.85 | 95% [91–98] n=118 | 78% [72–84] n=170 | 41% [18–65] n=17 | 58% [42–79] n=24 |
| reference-t0.90 | 90% [84–95] n=118 | 67% [60–74] n=170 | 29% [12–53] n=17 | 46% [29–67] n=24 |
| reference-t0.95 | 67% [58–75] n=118 | 52% [45–60] n=170 | 12% [0–29] n=17 | 33% [17–54] n=24 |

## Ablation

reference+remicache with one part of the checker turned off. "Alone" is threshold 0: every nearest entry goes to the checker, so it measures the checker without the similarity threshold. Δ is the change versus the full checker alone, in percentage points: a part is pulling its weight if turning it off raises the false hit rate.

| variant | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | t0.80 TH | t0.80 FH | alone TH | alone FH | Δ alone TH | Δ alone FH |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **all on** | not reached | not reached | not reached | 68.9% | 6.7% | 71.9% | 7.7% |  |  |

## Verifier modes

reference+remicache with the M5 verifier, by preset and by mode/band overrides (the first row is guards only). "Alone" is threshold 0 (every nearest entry goes to the checker). Verifier calls: share of all pairs where the verifier ran (alone run); verifier rejections: reject pairs and reuse pairs it turned from reuse into reject. Checker latency includes the verifier: p50 / p99 over all decisions of the alone run, and p99 over the decisions where the verifier ran.

| variant | verifier threshold | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | alone TH | alone FH | templated FH | freeform FH | verifier calls | verifier rejections (reject / reuse) | latency p50 / p99 ms | p99 with verifier ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference+remicache | – | not reached | not reached | not reached | 71.9% | 7.7% | 7.6% | 8.3% | 0.0% | 0 / 0 | 0.15 / 0.47 | – |
| reference+remicache+verifier-balanced | 0.118 | not reached | not reached | not reached | 66.7% | 0.0% | 0.0% | 0.0% | 34.0% | 15 / 7 | 0.17 / 11.27 | 11.93 |
| reference+remicache+verifier-lenient | 0.0074 | not reached | not reached | not reached | 71.1% | 4.6% | 4.1% | 8.3% | 11.6% | 6 / 1 | 0.14 / 9.56 | 10.15 |
| reference+remicache+verifier-strict | 0.7408 | not reached | not reached | not reached | 64.4% | 0.0% | 0.0% | 0.0% | 34.0% | 15 / 10 | 0.19 / 11.01 | 11.39 |

## Checker latency

Time inside `check()` per decision, guards only (no verifier), for the pairs whose nearest entry passed the threshold; median of the per-repeat percentiles. The word list loads before the first timed check. The cache's own hit latency (embedding + search) is in the Summary.

| run | p50 ms | p99 ms | decisions |
| --- | ---: | ---: | ---: |
| reference+remicache+verifier-balanced-t0.00 | 0.170 | 11.272 | 329 |
| reference+remicache+verifier-balanced-t0.70 | 0.156 | 11.504 | 314 |
| reference+remicache+verifier-balanced-t0.75 | 0.136 | 11.363 | 304 |
| reference+remicache+verifier-balanced-t0.80 | 0.141 | 11.105 | 289 |
| reference+remicache+verifier-balanced-t0.85 | 0.120 | 10.775 | 266 |
| reference+remicache+verifier-balanced-t0.90 | 0.132 | 10.911 | 236 |
| reference+remicache+verifier-balanced-t0.95 | 0.126 | 11.437 | 178 |
| reference+remicache-t0.00 | 0.151 | 0.469 | 329 |
| reference+remicache-t0.70 | 0.131 | 0.449 | 314 |
| reference+remicache-t0.75 | 0.126 | 0.414 | 304 |
| reference+remicache-t0.80 | 0.120 | 0.439 | 289 |
| reference+remicache-t0.85 | 0.119 | 0.419 | 266 |
| reference+remicache-t0.90 | 0.120 | 0.436 | 236 |
| reference+remicache-t0.95 | 0.123 | 0.405 | 178 |

## Pair errors and repeat disagreements

None: every pair in every run decided the same way in every repeat, with no errors.

## Limitations

- LiteLLM tested non-streaming only.
- reference+remicache: by design (fail closed), any system prompt difference is rejected, including the one-sentence → default pair labeled `reuse`, and earlier turns must match after whitespace and case normalization (typos or extra "thanks" turns are rejected). The structural guards are rules, not a language model: synonyms that change a guarded word ("peak" vs "highest"), aliases not in the word lists ("acetaminophen", "LTCG" vs "long term capital gains") and implicit vs explicit information are rejected, while swapped everyday nouns ("cats" vs "dogs") are not caught; see docs/METHODOLOGY.md.

## Runs

| run id | git commit | dirty | node | config |
| --- | --- | --- | --- | --- |
| 20261130T153506Z-gptcache-t0.70-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.7,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T154138Z-gptcache-t0.75-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.75,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T154822Z-gptcache-t0.80-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.8,"default_threshold":true,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T155453Z-gptcache-t0.85-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.85,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T160128Z-gptcache-t0.90-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.9,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T160810Z-gptcache-t0.95-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.95,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T161504Z-gptcache-t0.99-test | 4e63489f80 | false | v24.20.0 | `{"threshold":0.99,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261130T185351Z-litellm-t0.70-test | 22fcedc963 | false | v24.20.0 | `{"threshold":0.7,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261130T190005Z-litellm-t0.75-test | 22fcedc963 | false | v24.20.0 | `{"threshold":0.75,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261130T190620Z-litellm-t0.80-test | 22fcedc963 | false | v24.20.0 | `{"threshold":0.8,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261130T191235Z-litellm-t0.85-test | 22fcedc963 | false | v24.20.0 | `{"threshold":0.85,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261130T191852Z-litellm-t0.90-test | 22fcedc963 | false | v24.20.0 | `{"threshold":0.9,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261130T192512Z-litellm-t0.95-test | 22fcedc963 | false | v24.20.0 | `{"threshold":0.95,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261130T164823Z-omniroute-default-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","vector_cache":"off (default)","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T170629Z-omniroute-t0.70-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.7,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T172438Z-omniroute-t0.75-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.75,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T174330Z-omniroute-t0.80-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.8,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T180244Z-omniroute-t0.85-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.85,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T182340Z-omniroute-t0.90-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.9,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T184736Z-omniroute-t0.95-test | 4de19cb2f1 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.95,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per pair (vector cache)"}` |
| 20261130T152658Z-reference+remicache+verifier-balanced-t0.00-test | 05d90a111a | false | v24.20.0 | `{"threshold":0,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152707Z-reference+remicache+verifier-balanced-t0.70-test | 05d90a111a | false | v24.20.0 | `{"threshold":0.7,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152717Z-reference+remicache+verifier-balanced-t0.75-test | 05d90a111a | false | v24.20.0 | `{"threshold":0.75,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152726Z-reference+remicache+verifier-balanced-t0.80-test | 05d90a111a | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152735Z-reference+remicache+verifier-balanced-t0.85-test | 05d90a111a | false | v24.20.0 | `{"threshold":0.85,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152743Z-reference+remicache+verifier-balanced-t0.90-test | 05d90a111a | false | v24.20.0 | `{"threshold":0.9,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152751Z-reference+remicache+verifier-balanced-t0.95-test | 05d90a111a | false | v24.20.0 | `{"threshold":0.95,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261130T152800Z-reference+remicache+verifier-lenient-t0.00-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152806Z-reference+remicache+verifier-lenient-t0.70-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0.7,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152813Z-reference+remicache+verifier-lenient-t0.75-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0.75,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152820Z-reference+remicache+verifier-lenient-t0.80-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152826Z-reference+remicache+verifier-lenient-t0.85-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0.85,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152833Z-reference+remicache+verifier-lenient-t0.90-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0.9,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152839Z-reference+remicache+verifier-lenient-t0.95-test | 6f28cbbf6b | false | v24.20.0 | `{"threshold":0.95,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"lenient"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.0074,"verifier_mode":"gray","bands":{"high":0.95}}}` |
| 20261130T152553Z-reference+remicache+verifier-strict-t0.00-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152602Z-reference+remicache+verifier-strict-t0.70-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0.7,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152612Z-reference+remicache+verifier-strict-t0.75-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0.75,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152621Z-reference+remicache+verifier-strict-t0.80-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152630Z-reference+remicache+verifier-strict-t0.85-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0.85,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152639Z-reference+remicache+verifier-strict-t0.90-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0.9,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152647Z-reference+remicache+verifier-strict-t0.95-test | 0f55edd46c | false | v24.20.0 | `{"threshold":0.95,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"strict"},"report":"section","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.7408,"verifier_mode":"all","bands":{}}}` |
| 20261130T152507Z-reference+remicache-t0.00-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152513Z-reference+remicache-t0.70-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0.7,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152519Z-reference+remicache-t0.75-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0.75,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152525Z-reference+remicache-t0.80-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152531Z-reference+remicache-t0.85-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0.85,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152537Z-reference+remicache-t0.90-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0.9,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152543Z-reference+remicache-t0.95-test | c59caa53d0 | false | v24.20.0 | `{"threshold":0.95,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261130T152845Z-reference-t0.70-test | 41d6d3f650 | false | v24.20.0 | `{"threshold":0.7,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261130T152849Z-reference-t0.75-test | 41d6d3f650 | false | v24.20.0 | `{"threshold":0.75,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261130T152854Z-reference-t0.80-test | 41d6d3f650 | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261130T152859Z-reference-t0.85-test | 41d6d3f650 | false | v24.20.0 | `{"threshold":0.85,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261130T152904Z-reference-t0.90-test | 41d6d3f650 | false | v24.20.0 | `{"threshold":0.9,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261130T152910Z-reference-t0.95-test | 41d6d3f650 | false | v24.20.0 | `{"threshold":0.95,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
