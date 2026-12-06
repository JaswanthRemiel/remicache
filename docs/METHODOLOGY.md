# Methodology

Status: covers the dataset, isolated mode (M2), external baselines (M3), the checker (M4), the
verifier (M5) and crowded-cache mode (M6). Final results: `results/report-test.md` (isolated mode)
and `results/report-crowded-test.md` (crowded-cache mode).

## Dataset

See [`datasets/DATASHEET.md`](../datasets/DATASHEET.md): how pairs are built, labels, splits,
the blind audit, and limitations. Short version: each pair has a cached request A, a new request B,
and a label (`reuse` if A's answer is correct for B, `reject` if not), plus a category and an origin
(templated or freeform).

## Protocol: isolated mode

Each system under test is treated as a black box that answers OpenAI-style chat requests.
Upstream is `mock-upstream`, a fake OpenAI-compatible server whose every answer contains a unique
id: `[resp:<16 hex>]`.

For each pair:

1. Clear the system's cache.
2. Send A. The cache is empty, so the answer comes from the mock with a fresh id. The runner
   records an error if that id was seen before (the cache wasn't cleared).
3. Send B.
4. If B's answer carries A's id, the system reused A's answer (**hit**); otherwise it's a **miss**.

The runner never asks the system whether it hit. Systems may report internals (the reference
cache reports similarity) for analysis only. Requests are sent one at a time. Latency is wall
clock per request, measured in the runner. Streaming (`--stream`) sends `stream: true` and joins
the SSE deltas.

## Protocol: crowded-cache mode

Crowded-cache mode (`--mode crowded`) still measures **adversarial pairs, not representative
traffic**, but in a cache crowded with competing entries:

1. Clear the cache once per repeat.
2. Preload a fixed list of entries in a seeded order (seed 20261201), one request at a time. The
   list holds every unique A side of the split, then distractors:
   - **hard**: this split's own seed templates with two slots changed at once (never a synonym or
     a covered value), so each differs in meaning from every pair side of its seed;
   - **in-domain**: the pair sides of the other split (same domains and style; the dataset's
     near-duplicate rule keeps them below 0.9 similarity to this split);
   - **easy**: human-written prompts from Dolly 15k and oasst1, built locally from pinned
     downloads (see `datasets/LICENSES.md`), filling up to `--cache-size`.

   No distractor has the text of a pair side of this split. A preload request the cache already
   answers from an earlier entry adds no entry of its own; the runner counts these ("absorbed").

3. Send every B side in a seeded order. B misses are cached as they happen, as in real traffic.
4. Classify each B black-box by the response id it gets: its pair's **own A**; an
   **equivalent** entry (B's exact request, cached as another pair's A or an earlier B, or an
   entry the dataset labels `reuse` for B), a right answer; **another entry** (another A, a
   distractor or an earlier B), a wrong answer whatever the label; or a **miss**.

Systems that write their cache asynchronously (LiteLLM, OmniRoute) get the same untimed settle
pause after every request as in isolated mode. There is no warmup (the preload warms up every
system). Repeats rerun the whole preload; any pair whose class differs between repeats is an error.

Metrics in this mode: true hit rate = `reuse` pairs given a right answer from cache; false hit
rate = `reject` pairs given a wrong answer from cache; **wrong-entry hit rate** = all pairs
answered from another entry; **upstream calls avoided** = B requests answered from cache, right
or wrong. No dollar estimate: on adversarial pairs it would mean nothing for real traffic.

OmniRoute runs with its auto-enabled provider rate limiter off in this mode
(`requestQueue.autoEnableApiKeyProviders: false`): at 60 requests per minute a 5,000-entry
preload would take over 80 minutes, and the limiter delays upstream calls without changing hit
decisions (DECISIONS.md). Its miss latency is therefore not comparable here and is not reported.

An extra, labelled variant checks the 3 nearest candidates instead of only the nearest
(`--candidates 3`, reference+remicache with the `balanced` preset only). Nearest-only is the
primary result.

## Systems

- **Reference naive cache** (`systems/reference.ts`):
  - embeds the **last user message** with a local model;
  - takes the nearest stored entry by cosine similarity;
  - serves it if the similarity is at or above the threshold, otherwise calls upstream and stores
    the answer.

  It ignores the system prompt, model, sampling params, tools and earlier turns, as many simple
  semantic caches do. So by construction it can't avoid `params` and `context` false hits when the
  final message is unchanged.

- **Embedding model:** `Xenova/all-MiniLM-L6-v2` (ONNX port of `sentence-transformers/all-MiniLM-L6-v2`,
  Apache-2.0) at a pinned revision, fp32, mean pooling, L2-normalized, run locally with
  Transformers.js. Its training data includes QQP, which is not part of this dataset.

- **GPTCache 0.1.44** (M3): the README semantic-cache setup (Onnx `paraphrase-albert-onnx`
  embedding, sqlite + faiss, `SearchDistanceEvaluation`) behind its OpenAI adapter, run in a
  Python sidecar. It also embeds only the last message's content. Its threshold scale differs
  from cosine (a hit means cosine ≥ 2t − 1), which is one reason systems are compared at operating
  points. The temperature-based random cache skip is seeded on every reset so repeats agree.

- **OmniRoute 3.8.54** (M3): run as a black-box gateway in front of the mock. Two configs: its
  shipped default (vector cache off) and the vector cache enabled with a threshold sweep,
  using the bench's MiniLM embeddings endpoint. Requests that its design excludes from caching
  count as misses.
- **LiteLLM 1.110.3** (M3): the SDK's `qdrant-semantic` cache (Qdrant v1.20.0) with the bench's
  MiniLM embeddings endpoint instead of its default paid embedding model. It embeds all messages
  and only matches requests with the same model and params, by design.
- **Settle pause**: for systems that write their cache asynchronously after responding (LiteLLM,
  OmniRoute), the runner waits 300 ms, untimed, between A and B. In real traffic, repeated
  questions are seconds apart. The pause is recorded in each result's config.
- **reference+remicache** (M4): the reference cache wrapped with the `remicache` checker v0.1.
  When the nearest entry reaches the threshold, the checker compares the two requests and the
  answer is reused only if it says `reuse`; otherwise the request goes upstream. Only the nearest
  entry is checked (isolated mode stores one entry per pair). Threshold 0 sends every nearest
  entry to the checker, which measures the checker on its own. The checker sees only the two
  plain requests: it imports nothing from the bench or the dataset generators (an isolation test
  enforces this). It runs, cheapest first, stopping at the first rejection:
  1. **Policy gate:** temperature must be explicitly 0 (missing or > 0 is rejected by default),
     no cached tool-call responses, no never-cache routes.
  2. **Context guard:** model, system prompt, tools and params must match (system prompt and
     earlier turns after whitespace and case normalization; params with explicit defaults such as
     `top_p: 1` dropped). Only the final user message may differ.
  3. **Structural guards** on the two final user messages, after lowercasing, expanding
     contractions and chat shorthand ("tmrw" → "tomorrow"), merging known phrases and correcting
     1-edit misspellings of unknown words: numbers, units and currencies, negation (including
     un-/non- prefixes and opposite words such as safe/risky), quantifiers and bounds,
     comparatives, direction (from/to and "than" roles), temporal expressions, target and format
     (programming language, output format, natural language, tone, length), and entities.
  - **Entities without an NLP model:** a word counts as an entity if it is in a hand-written list
    of names and aliases, has a telling shape (letters with digits, inner capitals, dotted names),
    is capitalized mid-sentence, or is missing from a common-English word list (ESDB, formerly
    SCOWL, size 50). Everyday words never count, so synonym swaps don't trip this guard. Entity
    sets must match in both directions.
  - **Typo tolerance** (on by default): an unknown word of 5+ letters matches a word one edit away
    with the same first letter, unless both are real words; never for numbers.
  - The word lists (names, units, shorthand, opposites) are written from general knowledge, not
    from the dataset. Changes driven by dev results are logged in `docs/DECISIONS.md`.

- **reference+remicache+verifier** (M5): the same, with the optional `remicache-verifier`
  package. After the guards (so it can never undo a guard's rejection), a local cross-encoder
  compares the two final user messages and can turn a reuse into a reject. Model:
  `cross-encoder/nli-deberta-v3-xsmall` (int8 ONNX, CPU; "same question" = the cached question
  entails the incoming one, one direction), chosen on dev by ROC AUC over all dev pairs among
  licensed candidates with Hub ONNX files, then the configuration meeting the x86 latency budget.
  The ONNX file is picked per CPU: ARM on arm64; on x64 the AVX-512 VNNI file if the CPU reports
  `avx512_vnni`, else the AVX2 file. Modes: `all` runs the verifier on every pair that
  passes the guards; `gray` skips it above a high similarity band. Presets (`strict`, `balanced`,
  `lenient`) set mode, bands and the verifier threshold only; they never relax the policy gate,
  context guard or guards. `balanced` (the default and the main-table system) is all mode. The
  model is loaded before timing; checker latency includes the verifier call.

## Metrics

- **True hit rate**: hits / `reuse` pairs. How much reuse the cache keeps.
- **False hit rate**: hits / `reject` pairs. How often it serves a wrong cached answer. Reported
  overall, per category, and for templated vs freeform pairs.
- **Precision**: `reuse` pairs among all hits.
- **Confidence intervals**: 95% percentile bootstrap. Each group's pairs are resampled with
  replacement, 2,000 times, with a fixed seed. When a group is all hits or all misses the interval
  collapses to a point, which understates the uncertainty for small groups.
- **Latency**: p50/p95/p99 per request for A and B, including the local HTTP round trip to the mock.
  Each system run first does a warmup of 20 pairs (discarded), then repeats the whole pass 3 times;
  each percentile is computed per repeat and the median across repeats is reported, so a burst of
  machine noise in one pass doesn't set the tail. Hit decisions must agree across repeats, otherwise the
  pair is recorded as an error.
- **Pairs with errors** are excluded from the rates and counted separately.

**What these rates are and aren't.** They are measured on adversarial near-duplicate pairs, chosen
to be hard. They show how a cache behaves on difficult cases, not how often such cases occur in real
traffic. Crowded-cache mode (below) adds many competing entries, still with adversarial pairs.

Headline numbers are always reported **per threshold and with the category mix**: the overall
false hit rate depends on which categories the split contains. The report also gives:

- **Operating points**: each system's false hit rate at a fixed true hit rate (80%, 85%, 90%),
  linearly interpolated between adjacent points of its threshold sweep. Raw thresholds aren't
  comparable across systems (different embedding models, similarity functions and score scales),
  so cross-system comparisons use operating points. Interpolated values have no confidence
  interval, and a target the sweep never reaches is shown as "not reached".
- **Wording vs context/params**: rates over the wording categories (number, unit, negation,
  entity, direction, comparative, temporal, quantifier, target_format, paraphrase) separately from
  context and params pairs, which keep the final message identical. A cache that embeds only the
  last user message can't tell context/params pairs apart, by design.

## Results files and reproducibility

Every `remicache-bench run` writes one JSON file per system configuration to `results/`. Each file
records:

- the git commit and whether the tree was dirty (captured before any result is written);
- Node version, platform and package versions;
- the dataset version, split and sha256 of the split file;
- the system config, including the embedding model revision;
- the bootstrap settings, the metrics, and every pair's outcome.

`remicache-bench report` rebuilds `results/report.md` and the SVG charts from these files only.

## Fairness and test-set discipline

- All tuning and development uses `dev`. The CLI refuses `--split test` without `--final`. Every
  look at test results is logged in `docs/DECISIONS.md`.
- External tools (M3) are run at their documented defaults and at a threshold tuned on `dev`, with
  pinned versions.
- The checker (M4) was developed on `dev` only. Templated dev pairs were inspected one by one;
  freeform dev pairs only as aggregates, so they stay a check on whether the guards generalize
  beyond the seed phrasing. Every dev-driven change is logged in `docs/DECISIONS.md`.

## Known limitations

- The dataset is small and was drafted with an AI assistant (see the datasheet). Per-category
  rates have wide intervals.
- Isolated mode measures one cached entry per pair. Crowded-cache mode adds competing entries, but
  its pairs are still adversarial and its distractors are not real traffic: neither mode gives a
  production hit rate or saving. Real-traffic replay with judged hits is a v0.2 goal.
- Crowded-cache mode counts a hit on any entry other than the pair's own A or a labelled
  equivalent as wrong. An unlabelled entry that happens to ask the same question (for example an
  in-domain or easy distractor that is a paraphrase of B) would be miscounted as wrong; distractors
  equal in text to a pair side are excluded, but paraphrases are not checked. For the final test run, a
  pre-registered classification sorts every wrong-entry hit into genuinely wrong or arguably equivalent
  (`results/report-crowded-test.md`, section 2).
- The mock upstream answers instantly, so latency numbers reflect the cache's own overhead plus
  local HTTP, not LLM time.
- **reference+remicache (checker v0.1)** rejects or misses by design or by rule limits:
  - Any system prompt difference is rejected (fail closed), including the one-sentence cached →
    default new pair that the dataset labels `reuse`.
  - Earlier turns must match after whitespace and case normalization: histories that differ by
    typos or extra turns ("thanks") are rejected.
  - Requests without a temperature are never reused by default (`allowMissingTemperature`).
  - Abbreviation vs full form is rejected (for example "LTCG" vs "long term capital gains"), as
    are aliases missing from the word lists ("acetaminophen" vs "paracetamol").
  - Synonyms that change a guarded word are rejected ("peak" vs "highest", "beat" vs "better").
  - Units aren't converted ("5 km" vs "5000 m" is rejected).
  - Swapped everyday nouns ("cats" vs "dogs", "debit" vs "credit") aren't caught: telling a
    synonym from a different noun needs a language model, which is the M5 verifier's job.
  - Typo tolerance can merge two unfamiliar names one edit apart (for example some drug names), or
    treat a name one edit from a common word as that word.
- **Verifier (M5):** the model, its thresholds and the default mode were chosen on 301 dev pairs,
  with only 6 freeform reuse and 11 freeform reject pairs, so they may not transfer to other
  phrasing. The verifier costs true hits (balanced: 82.5% vs 88.1% true hits with guards alone on
  dev, checker alone).
  - **Hardware:** the verifier meets the 25 ms p99 budget per call on Apple Silicon (Apple M5,
    about 11 ms) and on VNNI-capable x86 (Intel Xeon 6975P-C: 17.2 ms; AMD EPYC 9V45: 22.7 ms; both
    2-core CI runners with the AVX-512 VNNI file). On AVX2-only x86 it measured 28.2 ms p99 (the AVX2
    file on the Intel runner), over budget; on the AMD EPYC 9V45 the AVX2 file measured 25.0 ms. The
    VNNI file wasn't measured on the AMD EPYC 9V74 runner type. CI runners vary by run, so these are
    samples, not guarantees.
  - **One direction** (cached entails incoming) was chosen for latency. It lowers freeform AUC: 0.818
    vs 0.864 for both directions on the Intel x86 runner (tiny sample: 6 reuse, 11 reject).
  - **Thresholds** were set on the Mac. On x86 (AMD EPYC 9V45 scores) no reject pair changes
    decision at any preset; one reuse pair is rejected at strict that the Mac reuses (slightly more
    conservative on x86).
  - Gray mode can't catch swaps whose similarity is above the high band (a time-zone swap at 0.995
    on dev).
