# Decision log

One or two lines of reasoning per non-obvious choice. Newest at the bottom.

## 2026-11-25 (M0)

- **Node >=22, CI on 22 and 24.** Node 20 reached end of life in April 2026.
- **pnpm 12.23.0 via `packageManager` + corepack.** Latest pnpm; corepack pins the exact version for everyone.
- **TypeScript 6.0.3, not 7.x.** `typescript-eslint` 8.74 supports `<6.1.0` only. Revisit when it supports 7.
- **ESLint 10 flat config with `typescript-eslint` `strictTypeChecked`; Prettier 3; Vitest 5.** Standard, minimal setup. Plain `tsc -b` for builds (no bundler needed yet).
- **Strict compiler flags** (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). Catch parser and index bugs early; the guards will do a lot of string and array indexing.
- **Tests live next to source (`*.test.ts`) and are excluded from npm `files`.** Avoids a second tsconfig per package.
- **Layout change from SPEC:** the reference cache and mock upstream live in `packages/remicache-bench/src/` (they are TypeScript the runner needs and `npx remicache-bench` must ship them). `adapters/` keeps only the Python and OmniRoute adapters.
- **Checker isolation (anti-overfitting).** The `remicache` package may import only its own `src/`, Node builtins and its declared `dependencies`, never generator code, seed markup, perturbation metadata or the bench. Enforced by `packages/remicache/src/isolation.test.ts` (a test rather than an ESLint rule, because it also catches dynamic `import()` and `require`).
- **Test-set discipline.** During guard and verifier development (M4–M5) only `dev` is read. `test.jsonl` and per-pair test outcomes are not opened until the final evaluation run. Every time test results are viewed, it is logged here with date and reason.
- **Results are reported separately for templated vs freeform pairs** to show whether guards generalize beyond the templates they were developed against.
- **Licenses.** Code MIT; dataset files we author CC-BY-4.0. Recorded in `README.md` and `datasets/LICENSES.md`.
- **Dataset v0.1 uses no third-party paraphrase datasets.** PAWS/QQP/MRPC are sentence pairs rather than app prompts, QQP and MRPC can't be redistributed (or aren't verified), and common embedding models were trained on QQP. Revisit in v0.2.
- **No paid LLM judge in v0.1.** Labels are correct by construction (typed slots in seed templates) plus a blind manual audit (`pnpm dataset:audit`). Revisit in v0.2 for LLM-generated pairs.
- **OmniRoute canonical repo is `cheaper-inference/OmniRoute`.** The GitHub API redirects `diegosouzapw/OmniRoute` there; candidate pin `v3.8.54`, MIT.
- **GPTCache pin (for M3): release `0.1.44` from PyPI is the primary version**, because that is what users install. The latest repo commit may be tested as a separate run, labeled clearly as an unreleased commit.

## 2026-11-25 (M1)

- **Schema and validator live in `remicache-bench`** (`src/dataset/`), since the runner needs them and it is published. Generators, seeds, the build and the audit tool live in a private workspace package at `datasets/`. The checker package can't see either (isolation test).
- **zod 4** for the pair schema and for seed-file validation. One definition gives both types and runtime checks at the file boundary.
- **Perturbations are declared explicitly in seed markup** (`[[category:base|alt|=synonym]]` plus whole-sentence `variants`), not produced by vocabulary tables. Each label is decided once by whoever writes the seed, so labels are correct by construction and there is no table code to get wrong. The cost is authoring time.
- **One slot changes per templated pair.** Keeps the category label unambiguous. Mixed changes are covered by freeform pairs.
- **A/B orientation is randomized** with a fixed seed, so the base text isn't always the cached side.
- **Per-key PRNG** (mulberry32 seeded from sha256 of `remicache-v0.1:<key>`): adding a seed doesn't reshuffle unrelated pairs. Splits are by seed and stratified by domain: 50/50 for templated and context seeds, 25/75 dev/test for freeform.
- **Pair IDs are `<category>-<label>-<sha256(a,b)[:10]>`.** Stable across rebuilds as long as the content is unchanged. The blind audit tool never shows IDs.
- **`params` labels:** a different system prompt, model, temperature or tool set is `reject` (the answer may change, and serving another configuration's answer isn't a safe reuse). A trailing newline in the system prompt, or an explicit `top_p: 1` (the OpenAI default), is `reuse`. Model names are neutral placeholders (`model-a`, `model-b`).
- **Context labels follow meaning, not exact history.** An earlier conversation that differs only by casing, typos, a closing pleasantry or a swapped list order is `reuse` (`same_as`).
- **Neutral defaults on every request:** system `You are a helpful assistant.`, model `model-a`, `temperature: 0`. Caches that ignore these fields see only the message change.
- **Build output is committed and checked in CI** (rebuild, then `git diff --exit-code datasets/build`) along with a sha256 manifest. No timestamps in outputs, so rebuilds are byte-identical.
- **Freeform drafts are marked `source: generated:llm`, `review: pending`** because an AI assistant wrote them. They stay in the build so they can be reviewed in context, and the validator warns until each one is approved.
- **Blind audit:** a 300-pair sample stratified round-robin over category × label, shuffled. The tool shows every request field for both sides (never only the changed one) and never shows the label, category or ID. Skips are recorded separately and excluded from agreement. The last answer per pair wins.
- **Test-set access log.** M1: while building v0.1, all generated pairs (dev and test) were read to fix broken templates and wrong synonyms. This was before any checker code existed, and no system outcomes on test exist yet.
- **`tsBuildInfoFile` lives inside `dist/`** so deleting `dist/` always forces a rebuild (found when a clean rebuild silently skipped emitting).

## 2026-11-25 (pre-audit dataset changes)

- **More reuse pairs for direction, comparative and temporal** (now 17, 17 and 19), mostly synonyms and reorderings such as "cheapest"/"lowest-priced", "next week"/"in the coming week", and "Chennai → Delhi". One new seed (`shop-jio-plan`), which reshuffled the shopping-domain split. This happened before the audit sample was drawn.
- **Freeform splits are grouped by source as well as domain**, so adding handwritten pairs never moves drafted pairs between dev and test.
- **Audit sample frozen** in `datasets/audit/v0.1-sample.json` (key `audit`, build seed `remicache-v0.1`, sha256 of the build files it was drawn from, and 300 IDs). Handwritten pairs are excluded from it. `--draw` refuses to overwrite. `dataset:validate` warns if sampled IDs disappear (expected if drafts are edited after the audit).

## 2026-11-25 (M2)

- **Transformers.js 4.3.2** for local embeddings. Its install scripts (onnxruntime-node, protobufjs) are disabled via `allowBuilds: false`: the npm package already ships prebuilt CPU binaries for darwin, linux and win32, and the scripts only fetch optional GPU builds. Install is about 455 MB unpacked (ONNX runtimes for all platforms); the model is about 90 MB, cached in `.cache/models` (gitignored, cached in CI).
- **Reference embedding model: `Xenova/all-MiniLM-L6-v2` at revision `751bff3…`, fp32.** Small, fast, Apache-2.0, and a common default for sentence embeddings. It was trained partly on QQP, which this dataset doesn't use. The model is pluggable (`Embedder` interface).
- **The reference cache keys on the last user message only** and ignores system prompt, model, params, tools and history. This represents a naive cache; the checker (M4) is what's supposed to catch these cases.
- **Hit detection is black-box** (does B's answer carry A's `[resp:]` id?), the same protocol M3 uses for external gateways. Similarity is recorded for analysis only.
- **The in-process reference cache still calls the mock over real HTTP**, so its latency includes the same local round trip external systems will have.
- **No embedding memoization across runs:** every threshold run embeds its texts again, so its latency numbers stand alone. The model is warmed up once before timing.
- **Percentile bootstrap, 2,000 resamples, fixed seed.** Required by the spec. Known weakness: degenerate intervals at 0% and 100%. The report says so instead of switching methods.
- **Git state is captured once per process**, before results are written, so a multi-threshold run doesn't mark itself dirty.
- **`--split test` requires `--final`** as a guard against accidentally looking at test results.
- **Thresholds 0.70–0.95 in 0.05 steps** for the dev sweep. These are not tuned; the point is to show the trade-off curve.
- **CI smoke test**: 40 evenly spaced dev pairs at threshold 0.85 on Node 24, model cached by revision. Results go to a temp dir and are not committed.
- **Test-set access log (M2):** no test-split runs. The CLI guard was exercised once without `--final` (it refused, nothing was read).

## 2026-11-25 (post-M2 reporting changes)

- **Operating points are the cross-system comparison**, not raw thresholds: false hit rate at a true hit rate of 80/85/90%, linearly interpolated between adjacent sweep points, both over all categories and over wording categories only. No CI for interpolated values.
- **Wording vs context/params rates are reported separately.** Context/params pairs test whether a cache looks past the final message at all. A last-message cache fails them by design, which would otherwise dominate the overall rate.
- **Every report states that these are adversarial pairs**, not representative traffic (realistic mode is M6).
- **Latency protocol: 20 warmup pairs, then 3 timed repeats** of the full pass. Percentiles are over all samples, and hit decisions must agree across repeats. The M2 p99 of 8.5 ms at threshold 0.95 vs 3.2 ms at 0.85 came from single samples (p99 of 300 values is about the 3rd largest) with no warmup per system. The result schema is now `result@2`; the M2 `result@1` files are replaced by re-runs (still in git history).
- **Note for M4: the `remicache` package must stay lightweight.** Guards have zero heavy dependencies (no ML runtime, no native modules). The verifier and Transformers.js are an optional peer dependency or a separate package (for example `remicache-verifier`). Only `remicache-bench` depends on Transformers.js.
- **Latency percentiles are the median over repeats of the per-repeat percentile.** In the first re-run, slow B samples came in bursts inside a single repeat (for example 15 of 15 samples over 5 ms in one repeat at threshold 0.85), which points to machine interference rather than the cache. Taking the median across 3 repeats makes p99 robust to one disturbed pass.
