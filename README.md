# RemiCache

**Know when it's safe to reuse an LLM answer.**

https://github.com/user-attachments/assets/ca6d317c-5c5b-4c3d-840d-5884f648a937

Semantic caches match prompts by embedding similarity, so "Convert 5 USD to INR" and "Convert 50
USD to INR" can look like the same question and get the same cached answer. RemiCache is a small,
local checker that sits **inside** any semantic cache. When the cache finds a near match, RemiCache
decides whether reusing that answer is actually safe. It is **not a cache** itself.

> **Requests without a temperature are never reused by default.** Provider defaults are usually
> above 0, so RemiCache rejects reuse when the new request sets no `temperature`
> (`TEMPERATURE_MISSING`) or a non-zero one. You can opt in with `policy.allowMissingTemperature`
> or `policy.allowNonZeroTemperature`.

This repo has three packages:

| package              | what it is                                                                      | dependencies                            |
| -------------------- | ------------------------------------------------------------------------------- | --------------------------------------- |
| `remicache`          | the checker: policy gate, context guard, structural guards                      | none                                    |
| `remicache-verifier` | optional cross-encoder verifier (`cross-encoder/nli-deberta-v3-xsmall`, int8)   | Transformers.js; 87.4 MB model download |
| `remicache-bench`    | RemiCache Bench, a reproducible benchmark of false hits and true hits in caches | the two above, Transformers.js, zod     |

## Results (v0.1)

Every number below comes from a saved run in [`results/`](results/). The method is in
[docs/METHODOLOGY.md](docs/METHODOLOGY.md), and every decision and viewing of test results is
logged in [docs/DECISIONS.md](docs/DECISIONS.md). Results are on the frozen dataset v0.1 `test`
split: 329 deliberately hard pairs, 135 that should be reused and 194 that must not be. The final
run happened once, as pre-registered, after all development on the `dev` split. Machine: Apple M5,
10 cores, 16 GB, macOS, Node v24.20.0.

**Terms.** A _true hit_ is a `reuse` pair answered from cache. A _false hit_ is a `reject` pair
answered from cache: a wrong answer served to the user.

### Pre-registered result: the 80% target was not reached

The headline configuration is the reference cache wrapped with RemiCache and the verifier at the
**`balanced`** preset. **It did not reach the pre-registered 80%, 85% or 90% true-hit operating
points on test**, so its false hit rate at those points is "not reached". Its best result was:

| `balanced`, threshold 0 (every nearest entry goes to the checker) | test                                       |
| ----------------------------------------------------------------- | ------------------------------------------ |
| true hit rate                                                     | **66.7%** (90/135), 95% CI 59.3–74.8%      |
| false hit rate                                                    | **0.0%** (0/194), 95% upper bound **1.5%** |
| false hit rate, freeform pairs only                               | 0.0% (0/24), 95% upper bound 11.7%         |

The upper bounds are one-sided 95% Clopper-Pearson bounds. On dev the same configuration reached
82.5% true hits. Every lost true hit on test was a **rejection** (the request goes to the model, as
on a cache miss), never a wrong answer: the structural guards, developed on dev, reject rewordings
they haven't seen. Details:
[results/report-test.md](results/report-test.md), sections 1, 2 and 4.

The other systems reach 80% true hits only at much higher false hit rates (overall, interpolated):
reference cache 63.0%, GPTCache 0.1.44 77.3%, LiteLLM 1.110.3 58.1%, OmniRoute 3.8.54 60.0%.

![Threshold sweeps on the test split](results/charts/threshold-curve-test.svg)

### Exploratory comparison at about equal true hits (not pre-registered)

This comparison was chosen after the test results were seen, so read it as descriptive. For each
system it takes the swept threshold whose true hit rate is closest to `balanced`'s 66.7%.

| system (threshold)       | true hits      | false hits                     |
| ------------------------ | -------------- | ------------------------------ |
| RemiCache `balanced` (0) | 66.7% (90/135) | 0.0% (0/194), upper bound 1.5% |
| LiteLLM (0.95)           | 67.4% (91/135) | 46.4% (90/194)                 |
| GPTCache (0.95)          | 67.4% (91/135) | 64.4% (125/194)                |
| OmniRoute (0.95)         | 71.9% (97/135) | 50.0% (97/194)                 |
| reference (0.95)         | 60.0% (81/135) | 50.0% (97/194)                 |

Source: [results/report-test.md](results/report-test.md), section 3.

### Crowded-cache mode: many similar entries in one cache

The main results put each pair in its own empty cache. Crowded-cache mode preloads one cache with
2,000 entries (every test A side plus hard, in-domain and everyday distractors), then sends every B
side. So a request can also be answered from the **wrong entry**. **These are still adversarial
pairs, not representative traffic**, so the rates are not production hit rates or savings.

| `balanced`, nearest-only | true hits      | false hits               | wrong-entry hits | genuinely wrong answers | upstream calls avoided |
| ------------------------ | -------------- | ------------------------ | ---------------- | ----------------------- | ---------------------- |
| threshold 0              | 64.4% (87/135) | 0.0% (0/194), bound 1.5% | 2.1% (7/329)     | **2**                   | 47.7%                  |
| threshold 0.80           | 63.7% (86/135) | 0.0% (0/194), bound 1.5% | 1.8% (6/329)     | 0                       | 47.1%                  |

The wrong-entry hits were classified with a pre-registered rule. At threshold 0, **2 of the 7 are
genuinely wrong**: "reverse a string in python?" and "python reverse string??" were served the
cached answer for sorting strings in reverse alphabetical order. Both are `reuse` pairs, so the 0.0%
false hit rate doesn't count them. The other 5 (for example "38.0 °C" served "38 degrees Celsius")
are arguably equivalent.

104 of the 329 B requests (31.6%) have an exact copy in the cache, which lifts every system's true
hit rate. At their swept thresholds, the other systems get 18.5–62.2% true hits with 18.6–73.2%
false hits. Source:
[results/report-crowded-test.md](results/report-crowded-test.md).

![Threshold sweeps on the test split, crowded cache](results/charts/threshold-curve-test-crowded.svg)

## Quick start

```sh
npm install remicache
```

```ts
import { createChecker } from 'remicache';

const checker = createChecker(); // guards only; add a verifier below
const req = (content: string) => ({
  messages: [{ role: 'user' as const, content }],
  model: 'gpt-4o-mini',
  params: { temperature: 0 },
});

// Your cache found a near match; ask before reusing its answer.
const decision = await checker.check({
  incoming: req('Convert 50 USD to INR'),
  cached: req('Convert 5 USD to INR'),
  similarity: 0.97, // optional: the similarity your cache computed
});
// { verdict: 'reject', stage: 'guards', reasons: [{ code: 'NUMBER_MISMATCH', detail: '50 vs 5' }], ... }
```

Reuse the cached answer only when `decision.verdict === 'reuse'`; otherwise call the model. Every
rejection carries machine-readable `reasons`. With the optional verifier:

```sh
npm install remicache remicache-verifier
```

```ts
import { createChecker } from 'remicache';
import { createCrossEncoderVerifier } from 'remicache-verifier';

const verifier = await createCrossEncoderVerifier(); // downloads the pinned model on first use
const checker = createChecker({ preset: 'balanced', verifier });
```

The verifier runs after the guards and can only turn a `reuse` into a `reject`, never the reverse.
A check that runs past its latency budget (50 ms, or 100 ms with a verifier) is rejected: the
checker fails closed.

### Presets

Presets change only how the verifier is used. They never relax the policy gate, the context guard
or the structural guards. All were tuned on dev; the numbers are from test, threshold 0.

| preset         | verifier                                     | test true hits | test false hits   |
| -------------- | -------------------------------------------- | -------------- | ----------------- |
| (no verifier)  | none: guards only                            | 71.9%          | 7.7% (15/194)     |
| `strict`       | on every guard-passed pair, threshold 0.7408 | 64.4%          | 0.0% (bound 1.5%) |
| **`balanced`** | on every guard-passed pair, threshold 0.1180 | 66.7%          | 0.0% (bound 1.5%) |
| `lenient`      | only below similarity 0.95, threshold 0.0074 | 71.1%          | 4.6%              |

### Latency and hardware

Time inside `check()` per decision; the cache's own embedding and search time is extra.

| what                                         | machine                                        | p50     | p99      |
| -------------------------------------------- | ---------------------------------------------- | ------- | -------- |
| checker, guards only (test run)              | Apple M5, 10 cores, 16 GB                      | 0.15 ms | 0.47 ms  |
| checker with `balanced` verifier (test run)  | Apple M5, 10 cores, 16 GB                      | 0.17 ms | 11.27 ms |
| verifier call, AVX-512 VNNI file             | GitHub x86 runner, Intel Xeon 6975P-C, 2 cores | 13.1 ms | 17.2 ms  |
| verifier call, AVX-512 VNNI file             | GitHub x86 runner, AMD EPYC 9V45, 2 cores      | 9.7 ms  | 22.7 ms  |
| verifier call, AVX2 file (CPUs without VNNI) | GitHub x86 runner, Intel Xeon 6975P-C, 2 cores | 18.2 ms | 28.2 ms  |

The target was p99 ≤ 25 ms per verifier call on x86. It was met on the two runners whose CPUs have
AVX-512 VNNI, and missed with the AVX2 file used on other x86 CPUs. Source: docs/DECISIONS.md
(M5 x86 entries) and [results/report-test.md](results/report-test.md).

## Limitations

- **Adversarial pairs, not real traffic.** Every pair is a deliberately hard near-duplicate. The
  rates show behaviour on hard cases, not how often such cases occur in production.
- **Data provenance.** Every pair in v0.1 was written by an AI assistant (Claude): all templated
  pairs and all 58 freeform drafts. Most freeform labels were also AI-reviewed: only 9 of the 58
  freeform pairs were reviewed by the author. The author then ran **two blind audit rounds**
  against the labels: **84.7%** agreement on 300 pairs (95% CI 80.2–88.3%) and **83.0%** on 100
  pairs (74.5–89.1%). Most disagreements were `reject` pairs the auditor would have reused. One
  auditor only, with no independent second audit. See
  [datasets/DATASHEET.md](datasets/DATASHEET.md).
- **Small freeform sample.** Test has 17 freeform `reuse` and 24 freeform `reject` pairs, so the
  freeform 0% false hit result is bounded only at 11.7%.
- **Rules, not a language model.** By design the checker rejects any system prompt difference and
  earlier turns that differ. The guards reject synonyms they don't know ("peak" vs "highest") and
  miss swapped everyday nouns ("cats" vs "dogs"). See docs/METHODOLOGY.md.
- **The test split has now been seen.** v0.2 needs a fresh test split, an independent second
  auditor and human-written pairs.
- Latency was measured on one Mac and three GitHub-hosted x86 runner types only.

## Reproduce

Requires Node 22+ and pnpm (via `corepack`).

```sh
corepack enable
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm dataset:validate                                  # validates the frozen dataset (schema, hashes)
pnpm bench run --split dev --systems reference,reference+remicache
pnpm bench report --split dev                          # rebuilds results/report.md and charts
```

- **Verifier runs:** add `--verifier default --preset balanced`. The model downloads on first use.
- **Crowded-cache mode:** `pnpm dataset:crowded easy` downloads the pinned Dolly 15k and oasst1
  files and builds the everyday distractors locally (they are not redistributed). Then add
  `--mode crowded --cache-size 2000 --repeats 3`.
- **External systems** (installed separately, never vendored):
  - GPTCache 0.1.44: a Python 3.9+ venv at `adapters/gptcache/.venv` with
    `adapters/gptcache/requirements.lock`.
  - LiteLLM 1.110.3: see [adapters/litellm/README.md](adapters/litellm/README.md) (Python 3.12
    venv, Qdrant v1.20.0 on port 6333).
  - OmniRoute 3.8.54: `npm install omniroute@3.8.54 --prefix external/omniroute`.
- **The test split** needs `--final`. The v0.1 test runs are done and logged; please don't tune on
  test.

## Licences

- Code: MIT ([LICENSE](LICENSE)).
- Dataset files we author: CC-BY-4.0.
- Third-party models, datasets and tools: see [datasets/LICENSES.md](datasets/LICENSES.md). The
  verifier model is Apache-2.0. The crowded-cache everyday distractors come from Dolly 15k
  (CC BY-SA 3.0) and oasst1 (Apache-2.0), so they are rebuilt locally from pinned downloads, not
  shipped.
