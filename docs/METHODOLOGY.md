# Methodology

Status: covers the dataset (v0.1 draft) and isolated-mode measurement (M2). Realistic mode, external
baselines and the checker are added in later milestones.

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

## Metrics

- **True hit rate**: hits / `reuse` pairs. How much reuse the cache keeps.
- **False hit rate**: hits / `reject` pairs. How often it serves a wrong cached answer. Reported
  overall, per category, and for templated vs freeform pairs.
- **Precision**: `reuse` pairs among all hits.
- **Confidence intervals**: 95% percentile bootstrap. Each group's pairs are resampled with
  replacement, 2,000 times, with a fixed seed. When a group is all hits or all misses the interval
  collapses to a point, which understates the uncertainty for small groups.
- **Latency**: p50/p95/p99 per request for A and B, including the local HTTP round trip to the mock.
- **Pairs with errors** are excluded from the rates and counted separately.

Headline numbers are always reported **per threshold and with the category mix**: the overall
false hit rate depends on which categories the split contains.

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

## Known limitations (so far)

- The dataset is small and was drafted with an AI assistant (see the datasheet). Per-category
  rates have wide intervals.
- Isolated mode measures one cached entry per pair. Realistic mode, with many competing entries,
  comes in M6.
- The mock upstream answers instantly, so latency numbers reflect the cache's own overhead plus
  local HTTP, not LLM time.
