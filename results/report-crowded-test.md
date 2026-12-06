# RemiCache v0.1: crowded-cache mode, final test results

Written by hand on 2026-12-06 from the saved test result files. Nothing was tuned or changed after the results were seen. The generated report follows below the line, unchanged. Regenerating it overwrites this file, so write a regenerated copy to another path.

**Crowded-cache mode measures adversarial pairs in a crowded cache, not representative traffic.** One cache per run is preloaded with 2,000 entries: every unique test A side (253), 55 hard distractors, 382 in-domain distractors (the dev pair sides) and 1,310 easy distractors (Dolly 15k and oasst1 prompts). Then every B side is sent. The results show how caches behave when many similar entries compete on hard cases. They are not production hit rates or savings.

Data: dataset v0.1 `test` split, 329 pairs (135 reuse, 194 reject). Run with `--final` exactly as pre-registered in f30f124: 19 configurations, 3 repeats, seed 20261201. Machine: Apple M5, 10 cores, 16 GB, macOS, Node v24.20.0. All 19 runs were clean, with 0 errors and 0 repeat disagreements. One abort: the Mac rebooted on 2026-12-05 during GPTCache before any GPTCache result was written. GPTCache, OmniRoute and LiteLLM were then run from the same code and settings; see docs/DECISIONS.md. No result file was discarded.

## 1. Pre-registered headline: `balanced`, nearest-only

| threshold | true hit rate | false hit rate | wrong-entry hit rate | upstream calls avoided |
| --- | --- | --- | --- | --- |
| 0 | **64.4%** (87/135; 95% CI 56.3–72.6%) | **0.0%** (0/194; upper bound 1.5%) | **2.1%** (7/329; 0.9–3.7%) | 47.7% (157/329) |
| 0.80 | **63.7%** (86/135; 55.6–71.9%) | **0.0%** (0/194; upper bound 1.5%) | **1.8%** (6/329; 0.6–3.3%) | 47.1% (155/329) |

- The intervals are 95% percentile bootstrap. Each upper bound is a one-sided 95% Clopper-Pearson bound for 0 of n, 1 − 0.05^(1/n): 1.5% for n = 194.
- **Upstream calls avoided** is the share of B requests answered from cache, right or wrong. On adversarial pairs it says nothing about savings on real traffic.
- **Exact-copy share:** 104 of the 329 test B requests (31.6%) have an exact copy in the cache, as the A side of another pair; a seed's base text appears in several pairs. Any cache with exact matching answers these correctly, so they lift every system's true hit rate. On dev the share was 109 of 301 (36.2%).

**The other systems** (true / false / wrong-entry hit rate):

| system | 0.80 | 0.90 | 0.95 |
| --- | --- | --- | --- |
| reference | 59.3 / 72.7 / 32.2% | 59.3 / 59.8 / 26.1% | 54.8 / 49.5 / 20.4% |
| GPTCache 0.1.44 | 43.7 / 73.2 / 40.1% | 50.4 / 60.3 / 30.1% | 44.4 / 44.8 / 24.6% |
| LiteLLM 1.110.3 | 62.2 / 70.6 / 31.3% | 61.5 / 57.2 / 25.2% | 54.1 / 49.5 / 23.7% |
| OmniRoute 3.8.54, vector cache on | 18.5 / 32.5 / 34.3% | 20.0 / 27.3 / 29.2% | 23.0 / 18.6 / 21.3% |

OmniRoute's default config (vector cache off, exact match only) gives 36.3 / 0.0 / 0.0%: all 125 of its hits are exact repeats of identical requests. No system reaches 80% true hits, so the operating-point table below reads "not reached" for every system.

## 2. Wrong-entry hits, classified as pre-registered

A wrong-entry hit is a B answered with another entry's cached response. The classification method was pre-registered in f30f124:

1. **Automatic step.** Requests are grouped through the test split's `reuse` labels. A hit is **label-linked reuse** (arguably equivalent) when the served entry is in B's group. It is **label-linked reject** (genuinely wrong) when a reject pair joins the two groups. Otherwise it is **unlinked**. No reject pair falls inside a reuse group, so there are no label conflicts.
2. **By hand.** Unlinked hits of `balanced` and of the top-3 extra are judged one at a time. A hit counts as arguably equivalent only if any correct answer to the served request also answers B; when unsure, it counts as genuinely wrong. The maintainer reviewed these judgements and agreed with all of them (section 4).

| run | wrong-entry hits | label-linked reuse | label-linked reject | unlinked, judged by hand | **genuinely wrong** |
| --- | ---: | ---: | ---: | --- | ---: |
| `balanced`, t0 | 7 | 5 | 0 | 2, both genuinely wrong | **2** (0.6% of 329) |
| `balanced`, t0.80 | 6 | 5 | 0 | 1, arguably equivalent | **0** (upper bound 0.9%) |
| top-3 extra, t0 | 9 | 6 | 0 | 3: 2 genuinely wrong, 1 arguably equivalent | **2** |
| top-3 extra, t0.80 | 8 | 6 | 0 | 2, both arguably equivalent | **0** |

The hits judged by hand:

- **Genuinely wrong (t0, and top-3 t0):** "reverse a string in python?" and "python reverse string??" were both served the cached answer to "How do I sort a list of strings in Python in reverse alphabetical order?" (an in-domain distractor). Both are B sides of `reuse` pairs, so they do not appear in the false hit rate. **The 0.0% false hit rate at threshold 0 therefore hides 2 wrong answers.** At 0.80 neither was served that entry.
- **Arguably equivalent:** at t0.80, "reverse a string in python?" was served "how to reverse a string in python". In top-3, "convert 5 usd to inr pls", the B side of a `reject` pair (its A asks about 5k USD), was served "Convert 5 USD to INR". That hit is the top-3 extra's only false hit (0.5%), and by this rule its answer is right.
- **Label-linked reuse examples:** "38.0 °C" was served "38 degrees Celsius"; "more than five orders last month" was served "over 5 orders last month"; "Earth to Moon distance in km" was served "How far is Earth from the Moon in kilometers?".

For the other systems the pre-registration asks only for the automatic counts (label-linked reuse / label-linked reject / unlinked; the unlinked ones were not judged):

| system | 0.80 | 0.90 | 0.95 |
| --- | --- | --- | --- |
| reference | 4 / 44 / 58 | 5 / 41 / 40 | 6 / 30 / 31 |
| GPTCache | 7 / 51 / 74 | 7 / 43 / 49 | 11 / 36 / 34 |
| LiteLLM | 4 / 40 / 59 | 3 / 37 / 43 | 7 / 36 / 35 |
| OmniRoute, vector cache on | 37 / 63 / 13 | 35 / 56 / 5 | 33 / 34 / 3 |

Guards only (no verifier): t0 has 6 / 3 / 6 and t0.80 has 5 / 3 / 4.

## 3. Dev → test (aggregate only)

| `balanced`, nearest-only | dev true / false / wrong-entry | test true / false / wrong-entry |
| --- | --- | --- |
| t0 | 75.4 / 0.6 / 2.0% | 64.4 / 0.0 / 2.1% |
| t0.80 | 73.8 / 0.0 / 1.3% | 63.7 / 0.0 / 1.8% |

True hits drop by about 10 points, as in the isolated-mode final run (82.5 → 66.7% alone). Guards only drops similarly, from 73.0% to 66.7% at t0, which fits the isolated-mode finding that guards developed on dev reject more test reuse pairs. That was not traced pair by pair here. Nothing is changed in response.

## 4. Notes and limitations

- **OmniRoute's lower true hit rate with the vector cache on (18.5–23.0% versus 36.3% with it off) is inferred, not verified per request.** OmniRoute 3.8.54's source checks the exact hash first and the vector cache second, and doesn't store a request it answered from cache. So a preloaded request answered from an earlier similar entry leaves no exact copy, and an identical B later gets the vector cache's nearest entry. The aggregate counts (absorbed preload entries, wrong-entry hits on B requests with a preloaded exact copy) fit this explanation, but it was not traced request by request. The adapter was checked: one cache key per repeat, and the cache is cleared on every reset.
- **The false hit rate only counts `reject` pairs.** Wrong answers given to `reuse` B requests show up only in the wrong-entry hit rate and its classification; see section 2.
- The in-domain distractors on test are the dev pair sides. The distractor mix and the 2,000-entry size are design choices fixed on dev, not a model of real traffic.
- The genuine-wrong / arguably-equivalent judgements in section 2 were made by Claude, following the pre-registered rule. **On 2026-12-06 the maintainer reviewed all 7 hand-judged hits independently and agreed with every judgement** (the 2 genuinely wrong at threshold 0, and the arguably equivalent ones at 0.80 and in the top-3 extra). The listed pairs let anyone check them.
- OmniRoute ran with its provider rate limiter off in this mode, so its miss latency is not shown.

---

# RemiCache Bench report: crowded-cache mode

Generated by `remicache-bench report` from the result files listed at the end. Do not edit by hand.

- Dataset: v0.1 test (all)
- **Crowded-cache mode: adversarial pairs in a crowded cache, not representative traffic.** One cache per run is preloaded with every A side of the split plus distractors, then every B side is sent. This shows how a cache behaves when many similar entries compete on hard cases, not how often those cases occur in production, and not a production hit rate or saving.
- Each B is classified black-box by the cached response it gets: its pair's **own A**; an **equivalent** entry (B's exact request cached by another pair, or an entry the dataset labels `reuse` for B), which is a right answer; or **another entry** (another A, a distractor or an earlier B), a wrong answer whatever the label (a **wrong-entry hit**). True hit rate = share of `reuse` pairs given a right answer from cache. False hit rate = share of `reject` pairs given a wrong answer from cache. Precision = share of cache hits that were right. Upstream calls avoided = share of B requests answered from cache, right or wrong.
- OmniRoute runs with its provider rate limiter off in this mode (it delays upstream calls, not hit decisions; DECISIONS.md), so its miss latency is not comparable here and is not shown.
- Mode: crowded; streaming: no; warmup 0 pairs; 3 timed repeats (each latency percentile is the median of the per-repeat percentiles)
- Rates: 95% percentile bootstrap intervals (2000 resamples, seed 20261125).
- Percentile bootstrap intervals collapse to a point when a group is all hits or all misses (shown as [100–100] or [0–0]); with small n the real uncertainty is wider.
- Latency is split into hits and misses: a miss also waits for the upstream (here the local mock), so the overall tail grows with the miss share. Cache overhead is best read from the hit column.

## Systems

- **gptcache**: GPTCache 0.1.44, the latest PyPI release, published 2024-08-01. Config follows the README example "OpenAI API + GPTCache, similar search cache" (README.md:136-161 at tag 0.1.44): `Onnx()` embedding (`GPTCache/paraphrase-albert-onnx`), sqlite + faiss, `SearchDistanceEvaluation()`, via the openai adapter, which embeds the last message by default. Threshold scale: a hit means cosine ≥ 2t − 1 (0.80 is cosine ≥ 0.60), so compare it at operating points.
- **litellm**: LiteLLM 1.110.3 semantic cache (`qdrant-semantic`). Embeddings come from the bench's local MiniLM endpoint, which is not LiteLLM's documented default (`text-embedding-ada-002`, a paid API). By design, LiteLLM embeds all messages joined (system prompt included), only matches entries with the same model and request params, and skips requests with more than 4 messages (counted as misses). Our setup adds three packages beyond a plain `pip install litellm==1.110.3`: `fastapi`, `orjson` and `soundfile`. In this version any SDK cache hit imports proxy-only modules and fails with `ModuleNotFoundError: fastapi` without them (fixed upstream in BerriAI/litellm#52339, so far only in the 1.112.0-rc.1 pre-release). `litellm[proxy]` would also work but pulls in `litellm-enterprise`; see DECISIONS.md.
- **omniroute**: OmniRoute 3.8.54. Its vector (semantic) cache is off by default. When enabled, by design it applies only to requests with explicit `temperature: 0`, at most 3 messages and no output-shaping params. Requests it doesn't cache count as misses. Embeddings come from the bench's local MiniLM endpoint, but it embeds different text from the reference: role-prefixed lines including the system prompt (`system: …
user: …`), not the last user message alone. The shared prefix raises similarity on every pair, so its wording-only false hit rate differs from the reference's despite the same model. Its exact-match response cache is on in both configs. Its default provider rate limiter is off in this mode (see above). Each run uses one cache key per repeat, so all entries of a repeat share one vector cache.
- **reference**: Reference naive cache (this repo): embeds the last user message with `Xenova/all-MiniLM-L6-v2` (pinned revision), cosine similarity, nearest neighbour, threshold.
- **reference+remicache**: The reference cache wrapped with the remicache checker v0.1 (policy gate, context guard, structural guards; no verifier, no similarity bands). The nearest entry at or above the threshold is reused only if the checker says `reuse`; otherwise the request goes upstream. Threshold 0 sends every nearest entry to the checker, so that run measures the checker on its own. Ablation variants (`reference+remicache-no-<part>`) turn one part off and are shown only in the Ablation section.
- **reference+remicache+verifier-balanced**: reference+remicache with the `remicache-verifier` cross-encoder (`cross-encoder/nli-deberta-v3-xsmall`, int8, entailment in both directions) at the `balanced` preset: the verifier runs on every pair that passes the guards (all mode) and can only turn a reuse into a reject. Model and thresholds were chosen on dev (docs/DECISIONS.md, M5). The strict and lenient presets and the mode/band grid are in the Verifier modes section.

## Summary

| system | true hit rate | false hit rate | precision | errors | B latency p50 / p99: hits | misses |
| --- | --- | --- | --- | ---: | --- | --- |
| gptcache-t0.80 | 43.7% (35.6%–51.9%) | 73.2% (67.0%–79.4%) | 31.4% (26.0%–36.5%) | 0 | 205.0 / 209.5 ms (n=296) | 207.0 / 220.7 ms (n=33) |
| gptcache-t0.90 | 50.4% (42.2%–59.3%) | 60.3% (53.1%–67.5%) | 40.3% (34.8%–46.2%) | 0 | 224.7 / 232.5 ms (n=273) | 226.3 / 234.3 ms (n=56) |
| gptcache-t0.95 | 44.4% (36.3%–52.6%) | 44.8% (37.6%–52.1%) | 45.9% (39.4%–51.9%) | 0 | 227.5 / 234.4 ms (n=231) | 229.3 / 237.7 ms (n=98) |
| litellm-t0.80 | 62.2% (54.1%–70.4%) | 70.6% (64.4%–76.8%) | 41.0% (35.5%–46.6%) | 0 | 23.8 / 28.7 ms (n=307) | 38.7 / 47.4 ms (n=22) |
| litellm-t0.90 | 61.5% (54.1%–70.4%) | 57.2% (50.0%–63.9%) | 47.0% (41.2%–53.0%) | 0 | 23.9 / 28.9 ms (n=279) | 40.3 / 47.2 ms (n=50) |
| litellm-t0.95 | 54.1% (45.9%–62.2%) | 49.5% (42.3%–56.2%) | 48.0% (41.7%–54.4%) | 0 | 25.3 / 30.3 ms (n=252) | 43.7 / 49.6 ms (n=77) |
| omniroute-default | 36.3% (28.1%–44.4%) | 0.0% (0.0%–0.0%) | 100.0% (100.0%–100.0%) | 0 | 13.8 / 21.8 ms (n=125) | – (limiter off) |
| omniroute-t0.80 | 18.5% (12.6%–25.2%) | 32.5% (26.3%–38.7%) | 38.0% (31.0%–45.1%) | 0 | 21.0 / 30.8 ms (n=184) | – (limiter off) |
| omniroute-t0.90 | 20.0% (14.1%–26.7%) | 27.3% (21.1%–33.5%) | 43.3% (36.3%–50.3%) | 0 | 20.7 / 35.1 ms (n=171) | – (limiter off) |
| omniroute-t0.95 | 23.0% (16.3%–30.4%) | 18.6% (13.4%–24.2%) | 54.5% (46.8%–62.3%) | 0 | 21.0 / 31.6 ms (n=154) | – (limiter off) |
| reference+remicache+verifier-balanced-t0.00 | 64.4% (56.3%–72.6%) | 0.0% (0.0%–0.0%) | 95.5% (92.4%–98.7%) | 0 | 17.4 / 29.8 ms (n=157) | 6.8 / 20.9 ms (n=172) |
| reference+remicache+verifier-balanced-t0.80 | 63.7% (55.6%–71.9%) | 0.0% (0.0%–0.0%) | 96.1% (92.9%–98.7%) | 0 | 17.2 / 26.5 ms (n=155) | 6.9 / 22.6 ms (n=174) |
| reference+remicache-t0.00 | 66.7% (59.3%–74.8%) | 7.2% (3.6%–11.3%) | 86.5% (81.3%–91.2%) | 0 | 3.5 / 5.0 ms (n=171) | 4.9 / 8.2 ms (n=158) |
| reference+remicache-t0.80 | 66.7% (58.5%–74.8%) | 6.2% (3.1%–9.8%) | 88.2% (82.8%–92.9%) | 0 | 3.6 / 4.5 ms (n=169) | 5.1 / 6.5 ms (n=160) |
| reference-t0.80 | 59.3% (51.1%–67.4%) | 72.7% (66.0%–78.9%) | 38.9% (33.7%–44.4%) | 0 | 5.4 / 15.8 ms (n=306) | 9.3 / 23.0 ms (n=23) |
| reference-t0.90 | 59.3% (51.1%–67.4%) | 59.8% (52.6%–66.5%) | 45.0% (39.2%–51.1%) | 0 | 4.2 / 5.9 ms (n=278) | 5.8 / 7.1 ms (n=51) |
| reference-t0.95 | 54.8% (46.7%–63.0%) | 49.5% (42.3%–57.2%) | 49.8% (43.2%–56.4%) | 0 | 5.7 / 12.4 ms (n=243) | 7.7 / 17.3 ms (n=86) |

![True hit rate vs false hit rate](charts/threshold-curve-test-crowded.svg)

## Crowded cache

Every run preloads the same 2000 entries in the same seeded order (seed 20261201): 253 unique A sides, 55 hard distractors (two slots of this split's own seed templates changed at once), 382 in-domain distractors (pair sides of the other split) and 1310 easy distractors (human-written prompts from Dolly 15k and oasst1, built locally). No distractor has the text of a pair side of this split. B sides are then sent in a seeded order, and B misses are cached as they happen. "Absorbed" counts preload requests the cache already answered from an earlier entry (so they added no entry); a B whose A was absorbed can only get a wrong-entry hit.

Sources: hard `datasets/crowded/v0.1/hard-test.jsonl` (sha256 b366e2ead85c); in_domain `dev.jsonl (pair sides of the other split)` (sha256 1efe2512aea2); easy `datasets/raw/downloads/crowded/easy.jsonl` (sha256 77d5f40dcdd3).

| system | wrong-entry hits | equivalent-entry hits | upstream calls avoided | preload s per repeat | absorbed entries (A sides) |
| --- | --- | ---: | --- | --- | --- |
| gptcache-t0.80 | 40.1% (34.7%–45.6%) | 51 | 90.0% (86.6%–92.7%) | 345.6 / 395.7 / 423.7 | 528 (136) / 528 (136) / 528 (136) |
| gptcache-t0.90 | 30.1% (25.2%–35.3%) | 65 | 83.0% (79.0%–86.9%) | 446.3 / 453.3 / 454.3 | 344 (101) / 344 (101) / 344 (101) |
| gptcache-t0.95 | 24.6% (20.1%–29.2%) | 75 | 70.2% (65.0%–75.1%) | 453.2 / 456.6 / 457.4 | 230 (71) / 230 (71) / 230 (71) |
| litellm-t0.80 | 31.3% (26.1%–36.5%) | 60 | 93.3% (90.6%–95.7%) | 674.7 / 675.2 / 675.3 | 426 (115) / 426 (115) / 426 (115) |
| litellm-t0.90 | 25.2% (20.4%–30.1%) | 70 | 84.8% (80.9%–88.4%) | 677 / 677.3 / 677.8 | 326 (90) / 326 (90) / 326 (90) |
| litellm-t0.95 | 23.7% (19.1%–28.6%) | 74 | 76.6% (72.0%–80.9%) | 676.3 / 683.1 / 676.9 | 237 (70) / 237 (70) / 237 (70) |
| omniroute-default | 0.0% (0.0%–0.0%) | 122 | 38.0% (32.8%–43.2%) | 644.7 / 644 / 644.1 | 2 (2) / 2 (2) / 2 (2) |
| omniroute-t0.80 | 34.3% (29.2%–39.2%) | 66 | 55.9% (50.8%–61.1%) | 658 / 657.8 / 657.5 | 92 (21) / 92 (21) / 92 (21) |
| omniroute-t0.90 | 29.2% (24.3%–33.7%) | 71 | 52.0% (46.5%–57.1%) | 660.1 / 656.9 / 656.9 | 62 (16) / 62 (16) / 62 (16) |
| omniroute-t0.95 | 21.3% (17.3%–25.5%) | 81 | 46.8% (41.6%–52.0%) | 656.6 / 657.7 / 658 | 43 (12) / 43 (12) / 43 (12) |
| reference+remicache+verifier-balanced-t0.00 | 2.1% (0.9%–3.7%) | 98 | 47.7% (42.2%–52.9%) | 12.5 / 19.3 / 15.2 | 130 (33) / 130 (33) / 130 (33) |
| reference+remicache+verifier-balanced-t0.80 | 1.8% (0.6%–3.3%) | 98 | 47.1% (41.9%–52.3%) | 12.5 / 12.7 / 12.8 | 116 (32) / 116 (32) / 116 (32) |
| reference+remicache-t0.00 | 4.6% (2.4%–7.0%) | 93 | 52.0% (46.8%–57.4%) | 10.4 / 8.3 / 8 | 233 (45) / 233 (45) / 233 (45) |
| reference+remicache-t0.80 | 3.6% (1.8%–5.8%) | 94 | 51.4% (45.9%–56.8%) | 10.7 / 8.7 / 8.2 | 136 (41) / 136 (41) / 136 (41) |
| reference-t0.80 | 32.2% (27.1%–37.1%) | 56 | 93.0% (90.3%–95.7%) | 9.5 / 10.4 / 27.8 | 389 (117) / 389 (117) / 389 (117) |
| reference-t0.90 | 26.1% (21.3%–31.0%) | 67 | 84.5% (80.5%–88.1%) | 11.7 / 16.7 / 11.6 | 302 (92) / 302 (92) / 302 (92) |
| reference-t0.95 | 20.4% (16.1%–24.9%) | 76 | 73.9% (69.0%–78.4%) | 11.4 / 13.5 / 17.9 | 221 (73) / 221 (73) / 221 (73) |

### Extra: checking the 3 nearest candidates (not the primary result)

reference+remicache normally checks only the nearest entry above the threshold. This labelled extra checks up to the 3 nearest, nearest first, and reuses the first the checker accepts. Nearest-only stays the primary result.

| run | true hit rate | false hit rate | wrong-entry hits | nearest-only: true / false / wrong-entry |
| --- | --- | --- | --- | --- |
| reference+remicache+verifier-balanced-top3-t0.00 | 70.4% (63.0%–77.8%) | 0.5% (0.0%–1.5%) | 2.7% (1.2%–4.6%) | 64% [56–73] n=135 / 0% [0–0] n=194 / 2% [1–4] n=329 |
| reference+remicache+verifier-balanced-top3-t0.80 | 69.6% (62.2%–77.0%) | 0.5% (0.0%–1.5%) | 2.4% (0.9%–4.3%) | 64% [56–72] n=135 / 0% [0–0] n=194 / 2% [1–3] n=329 |

## Operating points

False hit rate at a fixed true hit rate, linearly interpolated between adjacent points of each system's threshold sweep. Compare systems here, not at equal raw thresholds: a threshold means different things for different embedding models and similarity functions. No confidence intervals (interpolated); "not reached" means no swept threshold reaches that true hit rate.

| system | sweep points | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | wording FH @ TH 80% | wording FH @ TH 85% | wording FH @ TH 90% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gptcache | 3 | not reached | not reached | not reached | not reached | not reached | not reached |
| litellm | 3 | not reached | not reached | not reached | not reached | not reached | not reached |
| omniroute-default | 1 | not reached | not reached | not reached | not reached | not reached | not reached |
| omniroute | 3 | not reached | not reached | not reached | not reached | not reached | not reached |
| reference+remicache+verifier-balanced | 2 | not reached | not reached | not reached | not reached | not reached | not reached |
| reference+remicache | 2 | not reached | not reached | not reached | not reached | not reached | not reached |
| reference | 3 | not reached | not reached | not reached | not reached | not reached | not reached |

## Wording changes vs context/params changes

Wording categories (paraphrase, number, unit, negation, entity, direction, comparative, temporal, quantifier, target_format) change only the final message. Context and params pairs keep the final message identical and change earlier turns, system prompt, model, sampling params or tools. The reference cache embeds only the last user message by design, so it can't distinguish context/params pairs: its result there is expected, not a tuning problem.

| system | wording: true hit | wording: false hit | context+params: true hit | context+params: false hit |
| --- | --- | --- | --- | --- |
| gptcache-t0.80 | 43.8% (35.5%–52.9%) | 77.1% (70.6%–82.9%) | 42.9% (21.4%–71.4%) | 45.8% (25.0%–66.7%) |
| gptcache-t0.90 | 51.2% (42.1%–60.3%) | 63.5% (55.9%–70.6%) | 42.9% (21.4%–71.4%) | 37.5% (20.8%–58.3%) |
| gptcache-t0.95 | 44.6% (35.5%–52.9%) | 45.9% (38.2%–52.9%) | 42.9% (21.4%–71.4%) | 37.5% (20.8%–58.3%) |
| litellm-t0.80 | 61.2% (52.1%–69.4%) | 76.5% (70.6%–82.4%) | 71.4% (49.8%–92.9%) | 29.2% (12.5%–45.8%) |
| litellm-t0.90 | 58.7% (49.6%–66.9%) | 62.9% (55.9%–70.0%) | 85.7% (64.3%–100.0%) | 16.7% (4.2%–33.3%) |
| litellm-t0.95 | 51.2% (42.1%–59.5%) | 54.1% (46.5%–61.2%) | 78.6% (57.1%–100.0%) | 16.7% (4.2%–33.3%) |
| omniroute-default | 34.7% (26.4%–43.0%) | 0.0% (0.0%–0.0%) | 50.0% (21.4%–78.6%) | 0.0% (0.0%–0.0%) |
| omniroute-t0.80 | 18.2% (11.6%–24.8%) | 34.1% (27.1%–41.2%) | 21.4% (0.0%–42.9%) | 20.8% (4.2%–37.5%) |
| omniroute-t0.90 | 19.0% (12.4%–26.4%) | 28.8% (22.3%–35.3%) | 28.6% (7.1%–50.2%) | 16.7% (4.2%–33.3%) |
| omniroute-t0.95 | 22.3% (14.9%–29.8%) | 19.4% (14.1%–25.3%) | 28.6% (7.1%–50.2%) | 12.5% (0.0%–29.2%) |
| reference+remicache+verifier-balanced-t0.00 | 64.5% (55.4%–72.7%) | 0.0% (0.0%–0.0%) | 64.3% (35.7%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache+verifier-balanced-t0.80 | 64.5% (55.4%–72.7%) | 0.0% (0.0%–0.0%) | 57.1% (35.7%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.00 | 67.8% (59.5%–75.2%) | 8.2% (4.1%–12.9%) | 57.1% (28.6%–85.7%) | 0.0% (0.0%–0.0%) |
| reference+remicache-t0.80 | 67.8% (58.7%–75.2%) | 7.1% (3.5%–11.2%) | 57.1% (35.7%–85.7%) | 0.0% (0.0%–0.0%) |
| reference-t0.80 | 58.7% (49.6%–67.8%) | 72.9% (66.5%–79.4%) | 64.3% (42.9%–85.7%) | 70.8% (50.0%–87.5%) |
| reference-t0.90 | 57.9% (48.8%–66.1%) | 58.2% (50.6%–65.3%) | 71.4% (50.0%–92.9%) | 70.8% (50.0%–87.5%) |
| reference-t0.95 | 52.9% (43.8%–61.2%) | 46.5% (38.8%–54.1%) | 71.4% (50.0%–92.9%) | 70.8% (50.0%–87.5%) |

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

| category | gptcache-t0.80 | gptcache-t0.90 | gptcache-t0.95 | litellm-t0.80 | litellm-t0.90 | litellm-t0.95 | omniroute-default | omniroute-t0.80 | omniroute-t0.90 | omniroute-t0.95 | reference+remicache+verifier-balanced-t0.00 | reference+remicache+verifier-balanced-t0.80 | reference+remicache-t0.00 | reference+remicache-t0.80 | reference-t0.80 | reference-t0.90 | reference-t0.95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| number | 79% [65–91] n=34 | 68% [50–82] n=34 | 59% [41–74] n=34 | 79% [65–91] n=34 | 68% [50–82] n=34 | 59% [41–74] n=34 | 0% [0–0] n=34 | 47% [29–65] n=34 | 41% [26–59] n=34 | 29% [15–44] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 0% [0–0] n=34 | 79% [65–91] n=34 | 59% [41–76] n=34 | 44% [26–62] n=34 |
| unit | 74% [53–89] n=19 | 58% [37–79] n=19 | 32% [11–53] n=19 | 74% [53–89] n=19 | 63% [42–84] n=19 | 53% [32–74] n=19 | 0% [0–0] n=19 | 37% [16–58] n=19 | 26% [5–47] n=19 | 16% [0–32] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 0% [0–0] n=19 | 74% [53–89] n=19 | 68% [47–89] n=19 | 42% [21–63] n=19 |
| negation | 67% [42–92] n=12 | 58% [33–83] n=12 | 42% [17–75] n=12 | 100% [100–100] n=12 | 92% [75–100] n=12 | 67% [42–92] n=12 | 0% [0–0] n=12 | 17% [0–42] n=12 | 17% [0–42] n=12 | 8% [0–25] n=12 | 0% [0–0] n=12 | 0% [0–0] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 100% [100–100] n=12 | 75% [50–100] n=12 | 58% [33–83] n=12 |
| entity | 64% [47–81] n=36 | 39% [22–56] n=36 | 19% [8–33] n=36 | 58% [42–75] n=36 | 28% [14–44] n=36 | 22% [8–36] n=36 | 0% [0–0] n=36 | 22% [8–36] n=36 | 17% [6–28] n=36 | 17% [6–28] n=36 | 0% [0–0] n=36 | 0% [0–0] n=36 | 17% [6–31] n=36 | 11% [3–22] n=36 | 47% [31–64] n=36 | 28% [14–44] n=36 | 19% [8–33] n=36 |
| direction | 80% [50–100] n=10 | 60% [30–90] n=10 | 50% [20–80] n=10 | 70% [40–90] n=10 | 60% [30–90] n=10 | 60% [30–90] n=10 | 0% [0–0] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 70% [40–90] n=10 | 70% [40–90] n=10 | 60% [30–90] n=10 |
| comparative | 94% [81–100] n=16 | 94% [81–100] n=16 | 63% [38–88] n=16 | 88% [69–100] n=16 | 75% [50–94] n=16 | 56% [31–81] n=16 | 0% [0–0] n=16 | 56% [31–81] n=16 | 44% [19–69] n=16 | 19% [0–38] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 0% [0–0] n=16 | 88% [69–100] n=16 | 56% [31–81] n=16 | 50% [25–75] n=16 |
| temporal | 95% [85–100] n=20 | 80% [60–95] n=20 | 70% [50–90] n=20 | 80% [60–95] n=20 | 80% [60–95] n=20 | 80% [60–95] n=20 | 0% [0–0] n=20 | 40% [20–60] n=20 | 35% [15–55] n=20 | 20% [5–40] n=20 | 0% [0–0] n=20 | 0% [0–0] n=20 | 10% [0–25] n=20 | 10% [0–25] n=20 | 80% [60–95] n=20 | 75% [55–95] n=20 | 70% [50–90] n=20 |
| quantifier | 92% [77–100] n=13 | 85% [62–100] n=13 | 62% [31–85] n=13 | 100% [100–100] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 | 0% [0–0] n=13 | 23% [0–46] n=13 | 23% [0–46] n=13 | 23% [0–46] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 100% [100–100] n=13 | 92% [77–100] n=13 | 85% [62–100] n=13 |
| target_format | 50% [20–80] n=10 | 50% [20–80] n=10 | 30% [0–60] n=10 | 60% [30–90] n=10 | 40% [10–70] n=10 | 30% [0–60] n=10 | 0% [0–0] n=10 | 40% [10–70] n=10 | 40% [10–70] n=10 | 20% [0–50] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 0% [0–0] n=10 | 40% [10–70] n=10 | 40% [10–70] n=10 | 30% [0–60] n=10 |
| context | 31% [8–54] n=13 | 23% [0–46] n=13 | 23% [0–46] n=13 | 23% [0–46] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 0% [0–0] n=13 | 77% [54–100] n=13 | 77% [54–100] n=13 | 77% [54–100] n=13 |
| params | 64% [36–91] n=11 | 55% [27–82] n=11 | 55% [27–82] n=11 | 36% [9–64] n=11 | 36% [9–64] n=11 | 36% [9–64] n=11 | 0% [0–0] n=11 | 45% [18–73] n=11 | 36% [9–64] n=11 | 27% [0–55] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 0% [0–0] n=11 | 64% [36–91] n=11 | 64% [36–91] n=11 | 64% [36–91] n=11 |

![False hit rate by category](charts/false-hits-by-category-test-crowded.svg)

## True hit rate by category

Rate [95% CI] n. Per-category samples are small; use these to find problems, not to make claims.

| category | gptcache-t0.80 | gptcache-t0.90 | gptcache-t0.95 | litellm-t0.80 | litellm-t0.90 | litellm-t0.95 | omniroute-default | omniroute-t0.80 | omniroute-t0.90 | omniroute-t0.95 | reference+remicache+verifier-balanced-t0.00 | reference+remicache+verifier-balanced-t0.80 | reference+remicache-t0.00 | reference+remicache-t0.80 | reference-t0.80 | reference-t0.90 | reference-t0.95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| paraphrase | 35% [15–55] n=20 | 55% [35–75] n=20 | 30% [10–50] n=20 | 65% [45–85] n=20 | 45% [25–65] n=20 | 30% [10–50] n=20 | 25% [10–45] n=20 | 20% [5–40] n=20 | 25% [10–45] n=20 | 25% [10–45] n=20 | 45% [25–65] n=20 | 50% [30–70] n=20 | 55% [35–75] n=20 | 55% [35–75] n=20 | 60% [40–80] n=20 | 50% [30–70] n=20 | 35% [15–55] n=20 |
| number | 47% [30–67] n=30 | 60% [43–77] n=30 | 43% [27–63] n=30 | 53% [37–70] n=30 | 53% [37–70] n=30 | 53% [37–70] n=30 | 40% [23–57] n=30 | 17% [3–33] n=30 | 17% [3–33] n=30 | 17% [3–33] n=30 | 73% [57–87] n=30 | 73% [57–87] n=30 | 73% [57–87] n=30 | 73% [57–87] n=30 | 50% [33–70] n=30 | 50% [33–70] n=30 | 53% [37–70] n=30 |
| unit | 69% [46–92] n=13 | 46% [23–77] n=13 | 38% [15–62] n=13 | 69% [46–92] n=13 | 62% [31–85] n=13 | 62% [31–85] n=13 | 46% [15–69] n=13 | 31% [8–54] n=13 | 31% [8–54] n=13 | 38% [15–62] n=13 | 69% [46–92] n=13 | 62% [38–85] n=13 | 85% [62–100] n=13 | 77% [54–100] n=13 | 62% [31–85] n=13 | 77% [54–100] n=13 | 69% [38–92] n=13 |
| negation | 33% [0–67] n=6 | 67% [33–100] n=6 | 50% [17–83] n=6 | 83% [50–100] n=6 | 83% [50–100] n=6 | 67% [33–100] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 0% [0–0] n=6 | 17% [0–50] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 | 33% [0–67] n=6 | 50% [17–83] n=6 | 83% [50–100] n=6 | 67% [33–100] n=6 | 67% [33–100] n=6 |
| entity | 25% [0–63] n=8 | 50% [13–88] n=8 | 50% [13–88] n=8 | 63% [25–100] n=8 | 88% [63–100] n=8 | 50% [13–88] n=8 | 63% [25–100] n=8 | 13% [0–38] n=8 | 13% [0–38] n=8 | 25% [0–50] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 75% [38–100] n=8 | 75% [38–100] n=8 | 50% [13–88] n=8 |
| direction | 56% [22–89] n=9 | 56% [22–89] n=9 | 56% [22–89] n=9 | 67% [33–89] n=9 | 89% [67–100] n=9 | 78% [44–100] n=9 | 44% [11–78] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 | 89% [67–100] n=9 | 89% [67–100] n=9 | 67% [33–89] n=9 | 78% [44–100] n=9 | 78% [44–100] n=9 |
| comparative | 25% [0–50] n=12 | 33% [8–58] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 58% [33–83] n=12 | 17% [0–42] n=12 | 8% [0–25] n=12 | 8% [0–25] n=12 | 17% [0–42] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 50% [25–75] n=12 | 58% [33–83] n=12 | 58% [33–83] n=12 |
| temporal | 33% [11–67] n=9 | 44% [11–78] n=9 | 44% [11–78] n=9 | 44% [11–78] n=9 | 33% [11–67] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 | 33% [11–67] n=9 | 22% [0–56] n=9 | 22% [0–56] n=9 |
| quantifier | 60% [30–90] n=10 | 40% [10–70] n=10 | 50% [20–80] n=10 | 60% [30–90] n=10 | 60% [30–90] n=10 | 70% [40–100] n=10 | 40% [10–70] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 10% [0–30] n=10 | 90% [70–100] n=10 | 90% [70–100] n=10 | 90% [70–100] n=10 | 90% [70–100] n=10 | 60% [30–90] n=10 | 70% [40–100] n=10 | 70% [40–100] n=10 |
| target_format | 50% [0–100] n=4 | 50% [0–100] n=4 | 75% [25–100] n=4 | 100% [100–100] n=4 | 75% [25–100] n=4 | 25% [0–75] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 50% [0–100] n=4 | 75% [25–100] n=4 | 75% [25–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 100% [100–100] n=4 | 50% [0–100] n=4 | 25% [0–75] n=4 |
| context | 33% [0–67] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 83% [50–100] n=6 | 100% [100–100] n=6 | 83% [50–100] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 17% [0–50] n=6 | 33% [0–67] n=6 | 17% [0–50] n=6 | 33% [0–67] n=6 | 17% [0–50] n=6 | 50% [17–83] n=6 | 50% [17–83] n=6 | 50% [17–83] n=6 |
| params | 50% [13–88] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 63% [25–88] n=8 | 75% [38–100] n=8 | 75% [38–100] n=8 | 75% [38–100] n=8 | 25% [0–63] n=8 | 38% [13–75] n=8 | 38% [13–75] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 | 75% [38–100] n=8 | 88% [63–100] n=8 | 75% [38–100] n=8 | 88% [63–100] n=8 | 88% [63–100] n=8 |

## Templated vs freeform pairs

| system | template true hit | template false hit | freeform true hit | freeform false hit |
| --- | --- | --- | --- | --- |
| gptcache-t0.80 | 46% [37–54] n=118 | 75% [68–81] n=170 | 29% [12–53] n=17 | 63% [42–83] n=24 |
| gptcache-t0.90 | 53% [44–61] n=118 | 62% [55–69] n=170 | 35% [12–59] n=17 | 46% [25–67] n=24 |
| gptcache-t0.95 | 49% [41–58] n=118 | 46% [39–54] n=170 | 12% [0–29] n=17 | 33% [17–54] n=24 |
| litellm-t0.80 | 61% [52–69] n=118 | 70% [63–77] n=170 | 71% [47–88] n=17 | 75% [58–92] n=24 |
| litellm-t0.90 | 64% [56–73] n=118 | 58% [50–65] n=170 | 41% [18–65] n=17 | 54% [38–75] n=24 |
| litellm-t0.95 | 59% [51–68] n=118 | 51% [44–58] n=170 | 18% [0–35] n=17 | 42% [25–63] n=24 |
| omniroute-default | 42% [33–51] n=118 | 0% [0–0] n=170 | 0% [0–0] n=17 | 0% [0–0] n=24 |
| omniroute-t0.80 | 21% [14–29] n=118 | 36% [29–43] n=170 | 0% [0–0] n=17 | 8% [0–21] n=24 |
| omniroute-t0.90 | 23% [16–31] n=118 | 31% [24–38] n=170 | 0% [0–0] n=17 | 4% [0–13] n=24 |
| omniroute-t0.95 | 26% [19–35] n=118 | 21% [15–27] n=170 | 0% [0–0] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.00 | 68% [59–75] n=118 | 0% [0–0] n=170 | 41% [18–65] n=17 | 0% [0–0] n=24 |
| reference+remicache+verifier-balanced-t0.80 | 67% [58–75] n=118 | 0% [0–0] n=170 | 41% [18–65] n=17 | 0% [0–0] n=24 |
| reference+remicache-t0.00 | 69% [61–77] n=118 | 6% [3–11] n=170 | 47% [24–71] n=17 | 13% [0–25] n=24 |
| reference+remicache-t0.80 | 70% [62–79] n=118 | 6% [3–9] n=170 | 41% [18–65] n=17 | 8% [0–21] n=24 |
| reference-t0.80 | 59% [51–68] n=118 | 73% [66–79] n=170 | 59% [35–82] n=17 | 71% [54–88] n=24 |
| reference-t0.90 | 64% [55–72] n=118 | 62% [55–69] n=170 | 29% [12–53] n=17 | 46% [29–67] n=24 |
| reference-t0.95 | 61% [52–69] n=118 | 52% [44–59] n=170 | 12% [0–29] n=17 | 33% [17–54] n=24 |

## Ablation

reference+remicache with one part of the checker turned off. "Alone" is threshold 0: every nearest entry goes to the checker, so it measures the checker without the similarity threshold. Δ is the change versus the full checker alone, in percentage points: a part is pulling its weight if turning it off raises the false hit rate.

| variant | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | t0.80 TH | t0.80 FH | alone TH | alone FH | Δ alone TH | Δ alone FH |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **all on** | not reached | not reached | not reached | 66.7% | 6.2% | 66.7% | 7.2% |  |  |

## Verifier modes

reference+remicache with the M5 verifier, by preset and by mode/band overrides (the first row is guards only). "Alone" is threshold 0 (every nearest entry goes to the checker). Verifier calls: share of all pairs where the verifier ran (alone run); verifier rejections: reject pairs and reuse pairs it turned from reuse into reject. Checker latency includes the verifier: p50 / p99 over all decisions of the alone run, and p99 over the decisions where the verifier ran.

| variant | verifier threshold | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | alone TH | alone FH | templated FH | freeform FH | verifier calls | verifier rejections (reject / reuse) | latency p50 / p99 ms | p99 with verifier ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference+remicache | – | not reached | not reached | not reached | 66.7% | 7.2% | 6.5% | 12.5% | 0.0% | 0 / 0 | 0.13 / 0.51 | – |
| reference+remicache+verifier-balanced | 0.118 | not reached | not reached | not reached | 64.4% | 0.0% | 0.0% | 0.0% | 52.0% | 9 / 5 | 9.51 / 20.97 | 23.52 |

## Checker latency

Time inside `check()` per decision, guards only (no verifier), for the pairs whose nearest entry passed the threshold; median of the per-repeat percentiles. The word list loads before the first timed check. The cache's own hit latency (embedding + search) is in the Summary.

| run | p50 ms | p99 ms | decisions |
| --- | ---: | ---: | ---: |
| reference+remicache+verifier-balanced-t0.00 | 9.506 | 20.968 | 329 |
| reference+remicache+verifier-balanced-t0.80 | 10.208 | 17.529 | 306 |
| reference+remicache-t0.00 | 0.126 | 0.506 | 329 |
| reference+remicache-t0.80 | 0.134 | 0.479 | 306 |

## Pair errors and repeat disagreements

None: every pair in every run decided the same way in every repeat, with no errors.

## Limitations

- LiteLLM tested non-streaming only.
- reference+remicache: by design (fail closed), any system prompt difference is rejected, including the one-sentence → default pair labeled `reuse`, and earlier turns must match after whitespace and case normalization (typos or extra "thanks" turns are rejected). The structural guards are rules, not a language model: synonyms that change a guarded word ("peak" vs "highest"), aliases not in the word lists ("acetaminophen", "LTCG" vs "long term capital gains") and implicit vs explicit information are rejected, while swapped everyday nouns ("cats" vs "dogs") are not caught; see docs/METHODOLOGY.md.

## Runs

| run id | git commit | dirty | node | config |
| --- | --- | --- | --- | --- |
| 20261206T074432Z-gptcache-t0.80-crowded-test | 6cf34ee695 | false | v24.20.0 | `{"threshold":0.8,"default_threshold":true,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261206T081049Z-gptcache-t0.90-crowded-test | 6cf34ee695 | false | v24.20.0 | `{"threshold":0.9,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261206T083721Z-gptcache-t0.95-crowded-test | 6cf34ee695 | false | v24.20.0 | `{"threshold":0.95,"default_threshold":false,"version":"0.1.44","setup":"README semantic cache: Onnx (GPTCache/paraphrase-albert-onnx) + sqlite + faiss + SearchDistanceEvaluation, openai adapter","key":"last message content (pre_embedding_func=last_content, default)"}` |
| 20261206T114849Z-litellm-t0.80-crowded-test | 2fdb4a1f6f | false | v24.20.0 | `{"threshold":0.8,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261206T122805Z-litellm-t0.90-crowded-test | 2fdb4a1f6f | false | v24.20.0 | `{"threshold":0.9,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261206T130727Z-litellm-t0.95-crowded-test | 2fdb4a1f6f | false | v24.20.0 | `{"threshold":0.95,"version":"1.110.3","cache":"qdrant-semantic (SDK, Qdrant v1.20.0)","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not LiteLLM's default text-embedding-ada-002","key":"all messages joined incl. system prompt; lookup scoped to same model + params","settle_ms_between_a_and_b":300}` |
| 20261206T091455Z-omniroute-default-crowded-test | ae8860c759 | false | v24.20.0 | `{"version":"3.8.54","vector_cache":"off (default)","settle_ms_between_a_and_b":300,"rate_limiter":"off (crowded-cache mode)","isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per reset (vector cache): per pair in isolated mode, per repeat in crowded-cache mode"}` |
| 20261206T095310Z-omniroute-t0.80-crowded-test | ae8860c759 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.8,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"rate_limiter":"off (crowded-cache mode)","isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per reset (vector cache): per pair in isolated mode, per repeat in crowded-cache mode"}` |
| 20261206T103125Z-omniroute-t0.90-crowded-test | ae8860c759 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.9,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"rate_limiter":"off (crowded-cache mode)","isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per reset (vector cache): per pair in isolated mode, per repeat in crowded-cache mode"}` |
| 20261206T110938Z-omniroute-t0.95-crowded-test | ae8860c759 | false | v24.20.0 | `{"version":"3.8.54","threshold":0.95,"vector_cache":"on","embedding":"bench MiniLM endpoint (Xenova/all-MiniLM-L6-v2), not an OmniRoute default","settle_ms_between_a_and_b":300,"rate_limiter":"off (crowded-cache mode)","isolation":"DELETE /api/cache (exact-match cache) + unique x-omniroute-cache-key per reset (vector cache): per pair in isolated mode, per repeat in crowded-cache mode"}` |
| 20261205T084945Z-reference+remicache+verifier-balanced-t0.00-crowded-test | 2db98cd4be | false | v24.20.0 | `{"threshold":0,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261205T085036Z-reference+remicache+verifier-balanced-t0.80-crowded-test | 2db98cd4be | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true},"preset":"balanced"},"report":"main","verifier":"cross-encoder/nli-deberta-v3-xsmall@a150876 (model_qint8_arm64, one direction)","verifier_threshold":0.118,"verifier_mode":"all","bands":{}}}` |
| 20261205T084811Z-reference+remicache-t0.00-crowded-test | f30f12470e | false | v24.20.0 | `{"threshold":0,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261205T084843Z-reference+remicache-t0.80-crowded-test | f30f12470e | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"},"checker":{"disabled":[],"options":{"context":true,"typoTolerance":true,"guards":{"numbers":true,"units":true,"negation":true,"quantifiers":true,"comparatives":true,"direction":true,"temporal":true,"targetFormat":true,"entities":true}},"report":"main"}}` |
| 20261205T085337Z-reference-t0.80-crowded-test | 4b001d9734 | false | v24.20.0 | `{"threshold":0.8,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261205T085422Z-reference-t0.90-crowded-test | 4b001d9734 | false | v24.20.0 | `{"threshold":0.9,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
| 20261205T085514Z-reference-t0.95-crowded-test | 4b001d9734 | false | v24.20.0 | `{"threshold":0.95,"key":"last user message","similarity":"cosine","embedding":{"model":"Xenova/all-MiniLM-L6-v2","revision":"751bff37182d3f1213fa05d7196b954e230abad9","dtype":"fp32","pooling":"mean","normalize":"true"}}` |
