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

## 2026-11-25 (M3, external baselines, dev only)

- **GPTCache: PyPI 0.1.44** (the release users install), run through its README "semantic cache" setup: `Onnx()` embedding (`GPTCache/paraphrase-albert-onnx`, MIT, 768-d, downloaded unpinned from Hugging Face `main`), sqlite + faiss data manager, `SearchDistanceEvaluation()`, and the `gptcache.adapter.openai` adapter (openai 0.28.1) pointed at the mock with `openai.api_base`. The default `pre_embedding_func` (`last_content`) embeds only the last message's content.
- **GPTCache environment:** Python 3.9 venv in `adapters/gptcache/.venv` (system Python, gitignored). Packages that GPTCache would otherwise pip-install at runtime are pre-installed and pinned (`requirements.txt`; full `pip freeze` in `requirements.lock`). `numpy==1.26.4` is required: the `onnxruntime==1.14.1` that GPTCache pins is built against numpy 1.x.
- **GPTCache sidecar** (`adapters/gptcache/server.py`): a single-threaded stdlib HTTP server (GPTCache's core isn't thread-safe), exposing an OpenAI-compatible `/v1/chat/completions` and `/admin/reset`. Reset builds a fresh `Cache()` and data manager in a new temp dir and reuses the loaded Onnx model.
- **GPTCache determinism:** with temperature > 0 GPTCache skips the cache at random (numpy RNG). The sidecar seeds numpy on every reset so repeats agree. This touches only params pairs with temperature 0.8. GPTCache also pops `temperature` and never forwards it upstream; that is left as is (it's GPTCache's behaviour).
- **GPTCache threshold scale differs:** a hit means cosine ≥ 2t − 1 (squared L2 on unit vectors, `max_distance` 4). Default `similarity_threshold` is 0.8, i.e. cosine ≥ 0.6. Sweep: 0.70–0.95 plus 0.99, marked `default_threshold: true` at 0.80. "Tuned on dev" is represented by the operating-point view rather than one picked threshold.
- **LiteLLM: blocked, not run (superseded below).** It needs Python ≥ 3.10 (only 3.9 is installed), a Qdrant or Redis-with-search server, and an embedding model whose documented default (`text-embedding-ada-002`) is a paid API. The plan: python-build-standalone 3.12.16 (20261026) and Qdrant v1.20.0, both downloaded into `.cache/downloads` with checksums verified, the litellm 1.110.3 SDK with `qdrant-semantic`, and a local MiniLM `/v1/embeddings` endpoint. Unpacking and running those binaries was blocked by the session's safety check and needs the maintainer's go-ahead.
- **OmniRoute: blocked, not run (superseded below).** `omniroute@3.8.54` is about 579 MB unpacked, over the 500 MB ask-first limit. Its vector cache is also off by default, needs an embeddings endpoint, applies only to requests with explicit `temperature: 0` and 3 or fewer messages, and isn't cleared by `DELETE /api/cache`. Waiting on the maintainer's approval.
- **Test-set access log (M3):** no test-split runs.
- **Latency is reported separately for hits and misses.** In the M3 dev runs (commit 79c53b9), reference-cache p99 for hits stayed at 2.5–3.1 ms at every threshold. Miss p99 was 3.7–4.6 ms at thresholds 0.70–0.80 and 9.4–10.3 ms at 0.85–0.95. Misses make a second HTTP round trip to the in-process mock, and their tail also varies between repeats (about 3.6 vs 10 ms), so the blended p99 grew with the miss share. Cache overhead is read from the hit column; the checker's own added latency is measured directly in M4.
- **GPTCache latency, about 200–250 ms per request, hit or miss**, is dominated by its default Onnx ALBERT embedding, which pads every query to 512 tokens (`padding="max_length"`). This is reported as measured; it is not a GPTCache tuning choice made here.

## 2026-11-25 (M3, maintainer decisions applied)

- **GPTCache threshold mapping, verified against the 0.1.44 source:**
  - `SearchDistanceEvaluation.evaluation` returns `max_distance - distance` with `max_distance=4.0` (`gptcache/similarity_evaluation/distance.py:34`, `49-56`).
  - The adapter computes `rank_threshold = (max_rank - min_rank) * similarity_threshold * cache_factor` (`gptcache/adapter/adapter.py:100`) and counts a hit when `rank_threshold <= rank` (`adapter.py:173`).
  - Vectors are L2-normalized on save and search (`gptcache/manager/data_manager.py:204-207`, `315`, `370`), and the index is faiss `IDMap,Flat` with `METRIC_L2` (`gptcache/manager/vector_data/faiss.py:28`). Faiss returns squared L2, which is 2 − 2·cos for unit vectors.
  - So a hit means 4 − (2 − 2·cos) ≥ 4t, i.e. **cos ≥ 2t − 1**, and the default `similarity_threshold=0.8` (`gptcache/config.py:40`) means **cos ≥ 0.6**.
  - Checked at run time: `adapters/gptcache/verify.py` sent 10 dev pairs (one per category) through plain GPTCache (README setup, stub LLM, no sidecar, no HTTP). Faiss distance equalled 2 − 2·cos to 4 decimals. All decisions matched the adapter's results and the cos ≥ 2t − 1 prediction: 10/10 at t=0.80 (all hits) and 10/10 at t=0.95 (7 hits, 3 misses). Output is in `results/verification/gptcache-0.1.44-manual-check.txt`.
- **GPTCache config source:** the README example "OpenAI API + GPTCache, similar search cache" (`README.md:136-161` at tag 0.1.44). The report notes that 0.1.44 was published on 2024-08-01. No latest-commit run, per the maintainer.
- **Downloaded Python/Qdrant archives deleted** unpacked and unrun (`.cache/downloads/` removed). The maintainer installs Python 3.12 with uv and runs Qdrant v1.20.0 via Docker.
- **LiteLLM adapter (run on dev, see below):**
  - Setup: LiteLLM 1.110.3 SDK with `qdrant-semantic` (`adapters/litellm`), with embeddings from the bench's `/v1/embeddings` endpoint serving the same pinned MiniLM. **This is not LiteLLM's default embedding model** (`text-embedding-ada-002`, a paid API).
  - LiteLLM has no default threshold, so the sweep is 0.70–0.95 (its docs use 0.8).
  - Reset deletes all points in the per-threshold Qdrant collection, because `/cache/flushall` doesn't support semantic caches. It then checks that the point count is 0.
  - A 300 ms untimed settle is added between A and B, because the cache write is a background task.
- **OmniRoute install record:**
  - `npm install` of `omniroute@3.8.54` in `external/omniroute/` (own `package.json`, outside the pnpm workspace; `external/` is gitignored), run on 2026-11-25 with npm's default settings.
  - On disk: **2.6 GB** of `node_modules`. The 579 MB figure was only the `omniroute` package's own unpacked size.
  - npm skipped all install scripts by default (`omniroute` postinstall, `better-sqlite3`, `keytar`, `esbuild`, `@swc/core`, `@parcel/watcher`), and none were approved. OmniRoute starts and its SQLite storage works without them on macOS arm64.
- **OmniRoute benchmark setup:**
  - Each run starts OmniRoute with a fresh temp `DATA_DIR`, a random `INITIAL_PASSWORD` and `OMNIROUTE_SERVER_HOST=127.0.0.1` (it binds 0.0.0.0 by default). It then logs in and, through the management API, creates an `openai-compatible` provider node pointing at the mock plus an active connection. Models are requested as `mock/<model>`.
  - Two configs are reported, as instructed. **Default:** vector cache off, as shipped; the always-on exact-match cache stays on. **Cache enabled:** `semanticCacheVectorEnabled` with a threshold sweep of 0.70–0.95 and embeddings from the bench MiniLM endpoint (dimension 384).
  - Requests that OmniRoute doesn't cache count as misses. By design these are requests without an explicit `temperature: 0`, with more than 3 messages, or with output-shaping params such as `tools`.
  - Isolation: on every reset, `DELETE /api/cache` (the exact-match cache, which ignores the cache-key header) plus a new random `x-omniroute-cache-key` (the vector cache).
  - A 300 ms untimed settle is added between A and B, because writes are fire-and-forget. A probe showed that the exact-match cache otherwise leaked across pairs, including from non-stream entries to stream requests.
- **OmniRoute latency, explained (full dev run):** the ~350 ms and ~39 s delays come from OmniRoute's default provider rate limiter, `DEFAULT_API_LIMITS` in `open-sse/config/constants.ts:349-355` (v3.8.54): `minTimeBetweenRequests: 350`, `requestsPerMinute: 60`, `concurrentRequests: 6`, described there as an auto-enabled safety net for API-key providers. A scratch probe (sequential requests to a logging mock, default config) showed a stall at exactly every 60th upstream request (#60, #120, #180, #240), all before OmniRoute contacted the upstream (about 39.3 s before, 8 ms after), ending at the 60 s window boundary. Raising the mock's keep-alive timeout didn't change it (6 stalls in a 6-minute check), and the mock change was reverted.
  - Kept the limiter at its default, because this is the shipped config. Hit decisions are unaffected; only upstream-bound requests (A, and B misses) wait. The report says the miss latency reflects the limiter under the benchmark's request rate, and points to the hit column for cache overhead. A re-run with the limiter disabled per connection (`rateLimitOverrides`) is possible if wanted (about 2 hours).
- **OmniRoute default-config hits:** 3 of 124 dev reuse pairs hit in the default config (vector cache off), all `params` pairs where one side adds an explicit `top_p: 1`. The exact-match cache treats that as identical to omitting it, which is correct for these pairs.
- **Results archive:** the `result@2` reference runs from 2bc72d5, which used pooled latency percentiles, moved to `results/archive/`. The report reads only `results/*.json`.

## 2026-11-25 (M3, LiteLLM run)

- **Environment (set up by the maintainer):** Python 3.12 via uv, and Qdrant v1.20.0 in Docker on port 6333. The venv is `adapters/litellm/.venv` (226 MB, gitignored). Its exact versions are in `adapters/litellm/requirements.lock`.
- **Extra packages for the cache-hit path:** in 1.110.3, a plain `pip install litellm` fails on the first semantic-cache _hit_ with `ModuleNotFoundError: fastapi`. The hit path (`litellm/caching/caching_handler.py:260`) imports `litellm.llms.anthropic.messages.native.response_cache`, which imports `litellm/proxy/...` modules. A 40-pair smoke test errored on 36 of 40 pairs. Misses worked.
  - LiteLLM's `litellm[proxy]` extra would fix this, but it pulls in `litellm-enterprise` (separate license), which our license policy excludes. Instead, only the three missing modules were added, pinned to the versions that extra resolves: `fastapi==0.165.0` (MIT), `orjson==3.13.0` (MPL-2.0 AND (Apache-2.0 OR MIT)) and `soundfile==0.14.0` (BSD-3-Clause). Their dependencies are starlette, annotated-doc, opentelemetry-api, cffi and pycparser (BSD, MIT and Apache). None are redistributed.
  - Found by repeatedly running a scratch probe (two identical completions against a stub server) and adding the missing module each time. The probe then gave a miss followed by a `cache_hit: True`.
- **Design rules checked in the 1.110.3 source** (described as design choices):
  - The text embedded is every message's content joined with no separator, system prompt included (`get_semantic_cache_prompt_from_messages`, `litellm_core_utils/prompt_templates/common_utils.py:376`).
  - Lookups are scoped to the same cache key, which for semantic caches excludes `messages`/`prompt`/`input` but keeps the model and every other param (`caching/caching.py:372-375`), as a Qdrant payload filter. So any change in model, temperature, `top_p`, tools and so on is a guaranteed miss, including an explicit default such as `top_p: 1`.
  - `max_messages` defaults to 4. Requests with more messages are neither looked up nor stored, so they count as misses.
  - New collections use binary quantization with rescoring. After each reset the collection holds only pair A's point, so the search is exact.
- **Smoke test (40 dev pairs, t=0.80, 2 repeats):** 93.8% true hits, 87.5% false hits, 0 errors, repeats agreed. Embeddings came from the bench endpoint: 384-dim vectors, and the dummy API key couldn't reach OpenAI.

## 2026-11-26 (M3 close-out, maintainer decisions applied)

- **OmniRoute rate limit: not overridden (maintainer decision).** No re-run with the limiter disabled. Hit latency is the fair comparison for cache overhead. Revisit only if M6 needs end-to-end latency.
- **Why OmniRoute's wording-only false hit rate differs from the reference's, with the same MiniLM.** It embeds different text:
  - `normalizeConversationForEmbedding` (`open-sse/services/cache/embeddingClient.ts:59-100`, v3.8.54) keeps the system prompt unless `excludeSystemPrompt` is set (default `false`, `open-sse/config/semanticCacheConfig.ts:74`). It takes the last `conversationHistoryDepth` messages (default 3, `:72`) and joins them as `role: text` lines.
  - Normalization is only `.trim()` on each message's text (`embeddingClient.ts:29`) and on the joined string (`:99`). There is no lowercasing or other text normalization. Vectors are compared by dot product as L2-normalized cosine (`memoryVectorStore.ts:152`).
  - So for our pairs it embeds `system: You are a helpful assistant.\nuser: <question>`, while the reference cache embeds `<question>`. The shared prefix pulls every pair closer: on dev wording reject pairs, mean MiniLM cosine is 0.932 for the OmniRoute text vs 0.895 for the last user message alone.
  - Check: re-embedding the 267 dev wording pairs with the OmniRoute-style text and thresholding at 0.85 reproduces all 267 of `omniroute-t0.85`'s hit decisions. The last-user-message text reproduces all 267 of `reference-t0.85`'s. Scratch script; the cosines come from the pinned bench embedder.
  - The report's OmniRoute note now says this in one line.
- **LiteLLM `fastapi` issue, reproduced and traced upstream (nothing filed):**
  - Repro: fresh venv, plain `uv pip install litellm==1.110.3` (`fastapi` not installed), stub chat/embeddings server, `qdrant-semantic` cache. Call 1 (miss) works; call 2 (hit) raises `ModuleNotFoundError: No module named 'fastapi'`. The same happens with `Cache(type="local")`, so it affects every SDK cache hit, not just semantic caches. Script and output are in `results/verification/litellm-1.110.3-cache-hit-repro.{py,txt}`.
  - Already reported as BerriAI/litellm#42195 (opened 2026-09-21 against 1.102.0, same import chain). It was closed 2026-11-18 as fixed on main by #52339 ("keep proxy-only imports off Messages streaming and cache-hit paths", merged 2026-11-17). Also related: #45379 (top-level `import soundfile` in a pass-through handler).
  - The fix isn't in any stable release yet. The merge commit isn't an ancestor of v1.108.16–v1.111.0 (they're on release branches). At v1.110.3, v1.110.4 and v1.111.0 (the latest on PyPI), `anthropic_passthrough_logging_handler.py` still has the top-level `from litellm.proxy.auth.auth_utils import …`. At v1.112.0-rc.1 (pre-release) it's gone. Checked 2026-11-26.
  - Docs: https://docs.litellm.ai/docs/caching/all_caches gives no install line for in-memory or Qdrant caching and doesn't mention `fastapi`, `litellm[proxy]` or this error. The only caching extra it names is `litellm[caching]`, for the disk cache.
  - The report now says our LiteLLM setup adds three packages beyond a plain install, and why.
- **Streaming:** LiteLLM was tested non-streaming only. This is listed under the report's Limitations. No streaming runs for now.
- **M3 closed on dev.**

## 2026-11-26 (dataset: claude.ai drafts, near-duplicate rule)

- **claude.ai drafts added** (`datasets/freeform/drafts-claudeai.json`). 20 freeform pairs were drafted by Claude in claude.ai without access to the dataset files and converted in Claude Code. The context pair `ca12`'s two histories were written in Claude Code from the maintainer's brief. They have `source: generated:llm` and their own author value (`claude-ai-draft`) and split stream. The maintainer approved the labels and categories, including the judgment calls (`ca01`, `ca03` and `ca09` as `entity`). The 19 kept are `review: approved`.
- **`ca05` dropped:** pair similarity 0.968 to template seed `code-git-undo` (keep vs discard the changes), i.e. the same pair. It was in dev and the seed in test.
- **Near-duplicate split inheritance (maintainer decision, threshold 0.90).** Any freeform pair, from any source including future handwritten pairs, whose pair-level similarity to an earlier pair is ≥ 0.90 takes that pair's split, overriding the ~25/75 freeform rule.
  - Reasoning: a test pair that nearly repeats a dev pair leaks dev tuning into the test score. The seed-based split can't catch this across sources, because freeform pairs have no shared seeds with templates. The candidates seen so far fall into two clear groups: rewordings of the same question pair at 0.93–0.97 (`ca05`, `ca01`), and same topic with a different contrast at 0.88 or below (`ca07` vs `d32`). So 0.90 sits between them.
  - Pair-level similarity = max over the two orientations of min(side A sim, side B sim). A side's text is all message contents joined (no system prompt), so context pairs compare whole conversations. The model is pinned `Xenova/all-MiniLM-L6-v2` at revision `751bff3`, fp32, the same as the reference cache. Model, threshold and overrides are written to `manifest.json`.
  - Direction: a pair may inherit only from templated pairs or from freeform pairs earlier in input order (Claude Code drafts → claude.ai drafts → handwritten), so adding a pair never moves an existing one. The freeform rule is applied first and the inheritance overrides it, so an inherited pair doesn't reshuffle its neighbours.
  - Platform stability: the build refuses a best match within ±0.001 of 0.90, because CPU float differences could flip it between machines. Validate counts anything ≥ 0.899 as a match.
  - Effect today: `ca01` → dev (0.931 to `code-quicksort`, a dev seed). None of the 40 Claude Code drafts has a match ≥ 0.90, so none of the 623 existing pairs moved (checked row by row against the previous build). The frozen audit sample is unchanged, and the claude.ai drafts aren't in it.
- **`pnpm dataset:validate` near-duplicate checks:** it fails on a freeform pair with a pair-level match ≥ 0.90 in the other split, and warns (lists) freeform pairs that have no pair-level match but have one side ≥ 0.90 similar to a side of another pair.
  - The warning list today has 15 entries, more than the 3 expected (`ca13`, `ca16`, `ca17`), because it also covers the Claude Code drafts. Some of those share a base question with another draft (`d19`/`d20`, `d34`/`d35`, `d37`/`d38`). Others match a template seed (`d09`, `d01`) or another draft (`d08`/`d09`, across splits). It also lists `ca07`, whose A side is 0.988 similar to `d32` (both in test). Warnings don't fail the build.
- **CI:** the dataset build and validate steps now need the model, so the model cache step runs on both Node versions, before the dataset steps.

## 2026-11-26 (first blind audit results, maintainer decisions)

- **Round 1 audit (300 pairs, maintainer, blind):** 254/300 = 84.7% agreement as first answered (95% Wilson CI 80.2–88.3%), 88.4% without `params` pairs. Reported as-is. The maintainer didn't re-answer pairs after seeing the labels.
- **Key confusion.** Round 1 used `r` = reuse / `j` = reject, a tool design mistake: "r" reads as "reject". 38 of the 46 disagreements were reject pairs answered reuse. The maintainer judged most of these afterwards as key slips, not label errors. All 32 "label looks right" disagreements keep their labels. Round 2 uses `1` = reuse / `2` = reject.
- **Report fix.** The disagreement list now shows what differs besides the final message (system, model, params, tools, earlier conversation). Before, context and params pairs looked identical in it; the audit screen itself always showed every field.
- **Scoring against the audited labels.** `audit/<round>-sample-pairs.json` snapshots the sampled pairs. Round 1's snapshot was taken from the build at commit e676a6d, where all 300 were unchanged since the draw. Without it, pairs later removed or relabeled would silently drop out of the as-answered numbers. The report adds subset lines (without removed/changed pairs, without params, without both) and lists the audited pairs that changed.
- **Model change stays `reject`** (maintainer decision). A user who picks a model expects that model's answer. Documented in DATASHEET.md.
- **Temperature-only `params` pairs dropped from v0.1** (6 pairs, 1 of them audited). Serving a sampled answer for a deterministic request, or the reverse, is a policy choice, not a question of meaning, and the RemiCache policy gate handles temperature. The mutation is retired in place, so the round-robin assignment of every other seed's mutation is unchanged.
- **Direction-aware system-prompt label:** "one short sentence" cached → default new is `reuse` (a short answer is still a correct answer). The reverse, and both directions of "answer in French", stay `reject`. This relabeled 2 pairs (1 audited).
- **Tools only where relevant.** The round-robin `get_weather` mutation had landed on 6 unrelated questions (index funds, string sorting, UK plugs, …), so it's retired and those pairs are removed (3 audited). Two explicit relevant-tool pairs replace it: `convert_currency` on `fin-convert-usd` and a weather/climate tool on `travel-weather`. Both are `reject` in either direction, because with a relevant tool the model may reply with a tool call.
- **`negation-reject-869c421df1` dropped** (credit score "lower it" vs "not lower it": the same facts, opposite yes/no polarity, ambiguous). The `not lower` alternative was removed from the seed.
- **Kept as labeled:** the three borderline pairs (cheapest vs fastest airport route, COD threshold, all vs any index funds).
- **Effect on the build:** 642 → 631 pairs (13 removed, 2 relabeled, 2 added). The other 627 rows are byte-identical (checked row by row). The near-duplicate inheritance is unchanged (`ca01` → dev only), and validate passes.
- **Round 2 audit drawn:** 100 pairs, after the fixes, stratified by category × label with key `audit2`, excluding all round-1 pairs by ID and by content (so the relabeled `params-reuse-1e83aa6b49` isn't re-audited). The validator now checks every round's frozen sample.
- **No human-written pairs in v0.1** (maintainer decision). The 40 Claude Code drafts will be reviewed after round 2.

## 2026-11-26 (second blind audit results, maintainer decisions)

- **Round 2 audit (100 pairs, maintainer, blind, keys `1`/`2`):** 83/100 = 83.0% agreement as answered (95% Wilson CI 74.5–89.1%), 88.2% without `params`. Reject pairs 75.0%, reuse pairs 97.2%. 16 of the 17 disagreements were reject pairs answered reuse.
- **Round-1 key-slip note revised.** With unambiguous keys, round 2 shows the same tendency as round 1 (reject agreement 74.0% → 75.0%), so the explanation that the round-1 flips were mostly key slips isn't supported. DATASHEET.md now says both rounds show the same tendency and reports both as answered.
- **Direction-dependent alternatives.** `negation-reject-713e960979` (remove duplicates while keeping the order, cached → without keeping the order, new) is relabeled `reuse`, because an order-preserving answer satisfies "order doesn't matter". The reverse direction would stay `reject`. Implemented as a `>` slot marker ("the base's answer also covers this alternative"), used only in `code-list-dedupe`; the pair's orientation is unchanged, so only its label (and id prefix) changed.
  - All seed slot alternatives and reject variants were checked for the same shape; none other qualifies. `support-password-reset` (without/with phone access) was considered and kept: the "without" answer works but isn't the answer to the question asked. Subset/superset filters (Goa hotels price and stars, phone RAM, invoices 6 vs 3) stay `reject`, consistent with the maintainer's ruling on the invoices pair. The 40 Claude Code drafts weren't scanned; the maintainer reviews them next.
  - Build effect: 1 pair relabeled; the other 630 are byte-identical.
- **Default prompt cached → "one short sentence" new stays `reject`** (maintainer decision; the auditor answered reuse on all 3 in round 2).
- **Model change stays `reject`** (maintainer decision), documented in DATASHEET.md as a benchmark definition matching how every tested cache keys requests. The auditor disagreed on all 6 model pairs across both rounds.
- **The other 11 round-2 disagreements keep their labels** (cheapest/most-expensive phone, before/after shipping, 4 number changes, at least/at most stars, PDF/CSV, Bash/Node.js, French prompt cached → default, paracetamol/acetaminophen).
- **Limitation added:** one auditor (the author); an independent second auditor is planned for v0.2.

## 2026-11-26 (Claude Code draft review)

- **Deleted drafts stay as split placeholders.** Deleting d08 from `drafts.json` would have moved d09 from dev to test: the freeform split rule shuffles each source and domain group and depends on the group's size. d09 was in the dev split used for the M3 runs. Deleted drafts now stay in the file with `review: "deleted"`. They take part in split assignment but aren't built, so a deletion never moves another pair (a test checks every draft).
- **Batch 1 (d01–d10):** d08 deleted (maintainer). The other 9 approved unchanged.
- **Batch 2 (d11–d20):** all 10 approved. d19 and d20 share A ("1,00,000 INR to USD") and are both kept: they test a real number change (10,000) vs the same number written differently (1 lakh).
- **Review provenance:** from batch 2 on, draft review decisions were made by Claude in claude.ai at the maintainer's request, not by the maintainer. Batch 1 (d01–d10) is author-reviewed; batches 2–4 (d11–d40) are AI-reviewed. Recorded in DATASHEET.md.
- **Batch 3 (d21–d30):** all 10 approved (AI-reviewed).
- **Provenance correction (claude.ai drafts):** the 2026-11-26 entry says the maintainer approved the `ca*` labels and categories. That approval message was drafted by Claude in claude.ai, so `ca01`–`ca20` are AI-written and AI-reviewed. DATASHEET.md is corrected; the earlier entry stays as written, and this one supersedes it.
- **Batch 4 (d31–d40):** all 10 approved (AI-reviewed). d34/d35 and d37/d38 share an A question and are both kept: in each pair one changes the meaning and one only changes the wording.
- **Audit "changed since" check fixed.** Approving drafts changed their `review` field, which made 22 round-1 pairs and 1 round-2 pair show as "changed". Now only the audited content counts (requests, label, category). The reports are back to 6 and 1 changed pairs.

## 2026-11-27 (dataset v0.1 frozen)

- **Frozen** as git tag `dataset-v0.1`: 630 pairs (dev 301, test 329). `manifest.json` sha256 `5f99c6b7de6b853268f8e8faf54dfe2bffbc41a90524e9a7110c7a4c47245461`; data file hashes are in DATASHEET.md and the manifest. Validation passes (no pending drafts; 14 one-side near-duplicate warnings, as reviewed).
- Any later data change is a new dataset version.

## 2026-11-28 (M4 plan)

- **Context guard has no exceptions** (maintainer decision). Any system prompt difference after whitespace and case normalization is `reject`, including the one-sentence cached → default new pair that the dataset labels `reuse`. Known limitation; on dev this costs 1 reuse pair (`params-reuse-1e83aa6b49`).
- **Earlier turns must match after whitespace and case normalization.** Histories that differ by typos or extra turns ("thanks") are rejected. Known limitation; on dev this costs 1 reuse pair (`context-reuse-9d734316bf`). No typo tolerance in the context guard.
- **Wording guards look only at the final user message.**
- **Bench system name:** `reference+remicache`. Ablations are labeled `reference+remicache-no-<guard>`.
- **Missing temperature is rejected by default** (fail closed); `allowMissingTemperature` opts out. The README must say prominently that requests without a temperature are never reused by default. No effect on dev: every request sets `temperature: 0`.
- **Public API takes one options object:** `check({ incoming, cached, similarity?, meta? })`, so M5 can add fields without breaking callers. `meta` carries `route` and `cachedResponseHadToolCalls` for the policy gate.
- **Presets and similarity bands move to M5**, where they are tuned on dev together with the verifier.
- **`fast-check` is a devDependency** for property-based tests. The isolation test allows devDependencies in `*.test.ts` files only.
- **Only the nearest candidate is checked.** In isolated mode the cache holds one entry per pair, so this changes nothing in M4. For M6 realistic mode: consider checking the next-nearest candidates when the nearest is rejected.
- **Public types accept `undefined` for optional fields** (`model?: string | undefined`), so callers compiled with `exactOptionalPropertyTypes` can pass their requests as they are. A non-numeric `temperature` is rejected (`TEMPERATURE_INVALID`, fail closed).

## 2026-11-29 (M4 checker v0.1)

- **Word list: ESDB (formerly SCOWL) size 50**, lowercase alphabetic entries, US and British spellings (`A,B,Z`, variant level 2), from `en-wl/wordlist` branch `v2` commit `1e5b7d3`. Licence checked from the repo's `Copyright` file (MIT-like; the notice ships in `packages/remicache/data/WORDS-LICENSE.txt`; recorded in `datasets/LICENSES.md`). It loads on the first `check()`, not on import (import 7 ms; first check about 8 ms extra, outside the timed part).
  - **Size 35 vs 50 on dev, templated pairs only, checker as first written:** threshold 0: true hits 98/120 both; false hits 25/164 (35) vs 27/164 (50). Threshold 0.80: 92/120 both; 21 vs 23. The 2 extra false hits with size 50 come from "tuple" and "unopened" being missing from size 35, which made the entity and direction guards treat them as names and reject by accident.
  - **Chose 50** because the dev difference is luck, not a rule, and size 35 lacks everyday words (laptop, app, website, online, smartphone) that would cause false rejections the templated dev pairs don't exercise. Package size: 227 kB packed, 810 kB unpacked.
- **Dev loop** (checker alone, threshold 0, dev split, `test.jsonl` not opened). Templated pairs were inspected one by one; freeform pairs only as aggregates.

  | round                         | templated true hits | templated false hits | freeform true hits | freeform false hits |
  | ----------------------------- | ------------------: | -------------------: | -----------------: | ------------------: |
  | 1 (as first written, size 50) |              98/120 |               27/164 |                3/6 |                2/11 |
  | 2                             |             106/120 |                8/164 |                3/6 |                2/11 |
  | 3                             |             107/120 |                7/164 |                3/6 |                2/11 |
  | 4 (final)                     |             108/120 |                7/164 |                3/6 |                2/11 |

  Changes, each a general rule with a unit test:
  - **Bugs fixed:** hyphenated words are split ("3-day", "worst-case", "non-inverter") unless a lexicon knows the whole; number words before am/pm are times ("nine am"); "one and a half" = 1.5; "degrees C/F" are Celsius/Fahrenheit, not the C language; units count after any number mention, not only digits; micro and milli units added (mcg, microseconds, milliseconds); "earlier" and "sooner" are time words, not comparatives; "during" doesn't change the time referred to; "evening" and "night" are one part of the day (as "tonight" = "this evening" already was); "more than" or "less than" without a number isn't a numeric bound; "each night" / "every day" are frequencies, not quantifiers; the "than" subject search skips numbers ("Pixel 9 better than").
  - **Direction guard generalized:** a from/to slot can be any content word, not only names, currencies, units or languages ("from savings to current", "a list to a tuple"); roles are compared only for words both messages mark, so a rephrasing without from/to never fires.
  - **Negation guard extended:** an un- or non- prefix on a real word reads as "not" ("unsafe" = "not safe", "unopened" ≠ "opened"); words on one axis with opposite signs in both messages are a mismatch (safe/risky, high/low, ascending/descending, enable/disable, buy/sell, …; `OPPOSITE_MISMATCH`). The opposites list is general knowledge, not taken from the pairs.
  - **Not changed (known limitations, written into METHODOLOGY.md):** swapped everyday nouns (cats/dogs, debit/credit, coffee/tea, children/adults) aren't caught: without a language model the checker can't tell a synonym from a different noun, which is the M5 verifier's job. Synonyms that change a guarded word ("peak" vs "highest", "beat" vs "better", "lower" vs "reduce", "weigh more" vs "heavier"), missing aliases ("Bharti Airtel", "acetaminophen"), "a single cup" vs "one cup", implicit vs explicit information ("each night" on one side only), audience changes ("for a medical student"), and the time-zone pair stay as they are. No aliases or words were added for individual dev pairs.

- **M4 dev results** (`results/report.md`; 91 runs from commit `edd2d81`, all `git_dirty: false`, 0 errors; written to `.cache/` during the runs and moved into `results/` afterwards so every process saw a clean tree). reference+remicache: false hit rate 2.3% at 80% true hits and 4.6% at 85% (reference alone: 59.6% and 64.4%); 90% true hits isn't reached (the checker alone reaches 88.1%, with 5.1% false hits). Checker latency p99 0.55–0.86 ms per decision.
  - **Ablation:** every structural guard and the context guard raise the false hit rate when turned off (numbers most: +24.0 points alone). **Policy gate and typo tolerance change nothing on dev:** every dev request sets `temperature: 0`, and the pairs contain almost no typos. They stay on for real traffic, but these results don't show they help.
  - **Overfitting signal:** checker alone, templated pairs: 90% true hits, 4% false hits; freeform pairs: 50% true hits (3/6), 18% false hits (2/11). The samples are tiny, but the guards fit the templated phrasing better than new phrasing.

## 2026-11-29 (M5 plan)

- **Verifier packaging:** a separate optional package, `remicache-verifier` (`packages/remicache-verifier`), holds Transformers.js. `remicache` only defines the `Verifier` interface (`name`, `score(cached, incoming)` in [0, 1], per-preset `thresholds`) and stays dependency-free.
- **The verifier can never overrule a guard's rejection.** It runs after the policy gate, the context guard and the structural guards, and can only turn a would-be reuse into a reject.
- **Pipeline after the guards:** similarity bands, then the verifier. Gray mode: similarity ≥ `high` → reuse, < `low` → reject, in between → verifier. All mode: the verifier runs on every pair that passes the guards; the low band still rejects; the high band is ignored. No similarity passed → the verifier runs. A verifier error or timeout is a reject (fail closed).
- **Latency:** verifier p99 ≤ 25 ms per call on CPU, on both the Mac and the x86 CI runner, with the hardware recorded next to every latency number. Default checker budget 100 ms with a verifier (50 ms without).
- **Presets** bundle verifier mode, bands and the verifier's per-preset threshold only. They never relax the policy gate, the context guard or the structural guards (`presets.test.ts` checks every preset, with and without a verifier). A preset without a verifier runs the guards only and adds a `NO_VERIFIER` warning to the decision. The initial values are placeholders until tuned on dev.
- **Model choice:** compare `cross-encoder/quora-distilroberta-base` (QQP), `cross-encoder/stsb-TinyBERT-L4` (STS-B; fp32 and int8) and `cross-encoder/nli-deberta-v3-xsmall` (MNLI + SNLI), each ≤ 150 MB. Choose the model on all 301 dev pairs (ROC AUC plus false hits at fixed true-hit levels, templated and freeform separately); use the guard-passed pipeline only to set the verifier threshold and confirm the end-to-end effect.
- **Platform files:** each repo has `onnx/model_qint8_arm64.onnx` (ARM) and `onnx/model_quint8_avx2.onnx` (x86 with AVX2, which every GitHub x86 runner has). The verifier picks the file by `process.arch`.
- **Both modes are measured on dev** (gray-zone only and all guard-passed pairs) and a default is chosen from the true hit, false hit and latency trade-off.
- `test.jsonl` stays closed until the single final run, which the maintainer approves separately. README text never quotes dev numbers as headline results.

## 2026-11-29 (M5 verifier model choice)

All numbers from `results/verification/m5-verifier-report.md` (scores in `m5-verifier-*.json`, generated by `bench verifier-scores` / `verifier-report`). Dev split only. Hardware for every number here: Apple M5, 10 logical cores, 16 GB, macOS (darwin 27.2.0), Node v24.20.0, ONNX Runtime CPU via Transformers.js 4.3.2, default threads, one call at a time after 10 warmup calls.

- **Chosen: `cross-encoder/nli-deberta-v3-xsmall` @ `a150876` (int8, 87.4 MB)**, "same question" = entailment in both directions (one batched call). It discriminates far better on all 301 dev pairs, including pairs the guards reject:

  | model (ARM file)                | AUC all | AUC templated | AUC freeform | FH @ TH 90% | p50 / p99 ms per call     |
  | ------------------------------- | ------: | ------------: | -----------: | ----------: | ------------------------- |
  | nli-deberta-xsmall              |   0.910 |         0.909 |        0.909 |       14.3% | 11.2 / 19.0 (both orders) |
  | quora-distilroberta (one order) |   0.771 |         0.786 |        0.455 |       47.4% | 3.4 / 7.1                 |
  | stsb-tinybert int8 (one order)  |   0.699 |         0.718 |        0.258 |       74.3% | 1.1 / 2.1                 |
  | stsb-tinybert fp32 (one order)  |   0.704 |         0.724 |        0.258 |       74.9% | 1.0 / 2.9                 |

  Scoring both orders didn't help the binary models (AUC within ±0.005). The QQP and STS-B models fall to chance or below on freeform pairs (AUC 0.455 and 0.258), the NLI model doesn't (0.909; n = 6 reuse, 11 reject, so this is a signal, not a measurement). All candidates meet the 25 ms p99 budget on the Mac; the NLI model is the slowest (p99 17.6 ms one order, 19.0 ms as used).

- **Per-preset thresholds** (set on the 120 guard-passed dev pairs from the M4 checker alone, ARM file; rule fixed before scoring: the highest threshold costing at most 10 / 5 / 2 points of end-to-end true hits versus guards alone, verifier on every guard-passed pair). Guards alone: 88.1% true hits, 5.1% false hits.

  | preset   | threshold | true hit | false hit |
  | -------- | --------: | -------: | --------: |
  | strict   |    0.2514 |    78.6% |      0.0% |
  | balanced |    0.0321 |    83.3% |      0.0% |
  | lenient  |    0.0045 |    86.5% |      0.6% |

  The thresholds are low because paraphrases often don't strictly entail each other; the score still separates the classes.

- **ARM vs AVX2 files:** both scored on the Mac (ONNX Runtime runs either file). Mean absolute score difference 0.010, max 0.599 (on a pair the guards already reject). With the ARM thresholds applied to the AVX2 file, false hits are identical at every preset and true hits differ by at most one pair (strict 100 vs 99, balanced 104 vs 105, lenient 109 vs 109 of 126). One threshold set is used for both files.
- **x86 latency:** the AVX2 file's latency on the Mac (p99 16.2 ms) says nothing about x86 hardware. CI now runs `bench verifier-scores --models nli-deberta-xsmall` on the x86 runner (Node 24 job), which prints the hardware and p50/p99; the number is recorded here once the maintainer shares the CI run. Until then the 25 ms budget is confirmed on the Mac only.
- The other candidates stay in the registry (with neutral thresholds) so the comparison can be reproduced; `DEFAULT_MODEL` is the NLI model.

## 2026-11-29 (M5 modes, bands, presets)

Dev only; all from `results/report.md` ("Verifier modes"). 70 runs: the grid from commit `ae9c548`, the presets from `ae9c548` (strict) and `74d68e0` (lenient rerun; that commit only changed the runner's error text), all `git_dirty: false`, 0 errors, no budget-overrun rejections in 17,540 checker decisions. Hardware for every latency here: Apple M5, 10 logical cores, 16 GB, macOS (darwin 27.2.0), Node v24.20.0.

- **Grid** (verifier threshold fixed at balanced 0.0321; numbers are the checker alone, threshold 0):

  | variant                                 |              true hit |          false hit |      verifier calls | checker p50 / p99 ms      |
  | --------------------------------------- | --------------------: | -----------------: | ------------------: | ------------------------- |
  | guards only (M4)                        |                 88.1% |               5.1% |                  0% | 0.15 / 0.66               |
  | all mode                                |                 82.5% |               0.0% |               39.9% | 0.27 / 20.54              |
  | all mode, low band 0.80                 |                 77.0% |               0.0% |               35.9% | 0.21 / 17.56              |
  | gray, high 0.90                         |                 85.7% |               2.3% |                6.0% | 0.16 / 15.10              |
  | gray, high 0.95                         |                 85.7% |               0.6% |               13.3% | 0.19 / 16.65              |
  | gray, high 0.98                         |                 82.5% |               0.6% |               21.9% | 0.18 / 19.52              |
  | gray, low 0.80, high 0.90 / 0.95 / 0.98 | 80.2% / 80.2% / 77.0% | 2.3% / 0.6% / 0.6% | 2.0% / 9.3% / 17.9% | p99 12.33 / 15.99 / 22.34 |

  The low band 0.80 only cost true hits (it rejects reuse pairs whose similarity is low), so no preset uses it.

- **The maintainer's concern holds:** the one reject pair gray mode lets through at high 0.95 is `direction-reject-caae07b2eb` ("What time is it in London when it's 9 am in Tokyo?" vs the reverse), at similarity 0.995: above the high band, so the verifier never sees it. All mode catches it.
- **Default (`balanced`): all mode, no bands, threshold 0.0321.** The only configuration with 0 false hits on dev (9 reject pairs the guards let through are all rejected by the verifier, at the cost of 7 reuse pairs). Fail closed: a wrong answer costs trust more than a miss. Cost versus gray 0.95: 3.2 points of true hits, the verifier on 40% of pairs instead of 13%.
- **Presets** (these are the placeholder values from the M5 plan commit, now confirmed by the grid, so the code didn't change): `strict` = all mode, threshold 0.2514 (77.8% true hits, 0.0% false hits); `balanced` = all mode, 0.0321 (82.5%, 0.0%); `lenient` = gray mode, high band 0.95, threshold 0.0045 (87.3%, 0.6%). End-to-end operating points: balanced 0.0% false hits at 80% true hits (85% not reached); lenient 0.6% at 80% and 85%; guards only 2.3% and 4.6%.
- **Freeform** (checker alone, n = 6 reuse, 11 reject): balanced 2/6 true hits, 0/11 false hits; guards only 3/6, 2/11. Too few pairs for a claim; the verifier removed both freeform false hits.
- **Latency:** checker p99 per decision with the verifier 17.6–20.5 ms for balanced across the threshold sweep (p99 over decisions that called the verifier: 23.45 ms at threshold 0), within the 25 ms budget on the Mac; the slowest single decision in all 70 runs took 63.1 ms (under the 100 ms budget). The x86 CI number is still pending (see the model-choice entry).
- **A transient flake, recorded:** the first lenient run had 3 pair outcomes whose hit decision differed between repeats (2 pairs, thresholds 0 and 0.75). The runner didn't record per-repeat decisions then. Repeat-scoring those pairs 30 times gave identical scores far above the threshold (0.98 and 0.80 vs 0.0045) and latencies ≤ 15 ms, so the verifier was stable; the cause wasn't captured. The runner now records each repeat's decision when repeats disagree (`74d68e0`), and the rerun had 0 errors. Those first-run files were discarded, not kept.
- **Chart:** the threshold chart has five validated colors; the verifier family isn't drawn (it is in every table). Revisit the chart for the README in M7.

## 2026-11-29 (M5 x86 latency: budget missed)

- **x86 CI runner** (CI run 46185795288, job "check (24)", commit `e4cf03a`): AMD EPYC 9V74 80-Core Processor, 2 logical cores, 8 GB, Linux 7.0.0-1020-azure, x64, Node v24.22.3, ONNX Runtime CPU via Transformers.js 4.3.2, default threads, one call at a time after 10 warmup calls, 301 dev pairs. File `onnx/model_quint8_avx2.onnx`.
  - **`cross-encoder/nli-deberta-v3-xsmall`, as used (both directions in one batched call): p50 46.2 ms, p99 90.0 ms per call** (a second pass of the same both-direction call: p99 78.3 ms). Load 2467 ms.
  - Mac, same model (ARM file, Apple M5, 10 cores): p50 11.2 ms, p99 19.0 ms. The x86 runner is about 4x slower at p50.
- **The chosen model misses the 25 ms p99 budget on x86** (90.0 ms vs 25 ms). Its p99 is also close to the 100 ms default checker budget with a verifier, so on this hardware some checks would hit the budget and be rejected (fail closed), costing true hits. Work on the final test run is paused until the maintainer decides how to proceed.
- The real-model unit test ran and passed on the runner (7 tests in `packages/remicache-verifier`).

## 2026-11-29 (M5 round 2: faster verifier candidates)

Maintainer decision: option 1 (smaller models) with option 2 (one direction) as a variant, option 3 (hardware-class budget) as the fallback. Acceptance: p99 ≤ 25 ms per call on the x86 CI runner and AUC within about 0.03 of DeBERTa's 0.910 on all 301 dev pairs; pick the best candidate that meets both.

- **Candidates** (licences and training data checked before downloading; `datasets/LICENSES.md`): `cross-encoder/nli-MiniLM2-L6-H768` and `cross-encoder/nli-distilroberta-base` (both Apache-2.0, SNLI + MultiNLI, int8 ARM and AVX2 files). **Excluded:** `MoritzLaurer/xtremedistil-l6-h256-mnli-fever-anli-ling-binary` and `MoritzLaurer/MiniLM-L6-mnli-binary` state no licence and ship no ONNX file; three `agentlans/*-nli` models don't state their training data and ship no ONNX file; `Pankaj8922/bert-small-nli` ships no ONNX file (`remicache-verifier` downloads models from the Hub at run time, so it needs a published ONNX export).
- **One direction** is now an option for NLI models (`symmetric: false`: entailment of cached → incoming only). Both directions stays the default. `bench verifier-scores` now times one direction and both directions for every model, and the DeBERTa score files were regenerated with true one-direction scores (the earlier files, from `aacacc6`, scored both directions only).
- **Mac results** (Apple M5, 10 cores, 16 GB, macOS, Node v24.20.0; `results/verification/m5-verifier-report.md`), ARM file:

  | candidate                          | AUC all | AUC templated | AUC freeform | p50 / p99 ms per call |
  | ---------------------------------- | ------: | ------------: | -----------: | --------------------- |
  | DeBERTa-v3-xsmall, both directions |   0.912 |         0.910 |        0.924 | 10.6 / 15.7           |
  | DeBERTa-v3-xsmall, one direction   |   0.918 |         0.918 |        0.894 | 6.7 / 10.1            |
  | MiniLM2-L6-H768, both directions   |   0.858 |         0.858 |        0.803 | 6.7 / 11.1            |
  | MiniLM2-L6-H768, one direction     |   0.865 |         0.866 |        0.818 | 3.7 / 7.5             |
  | distilroberta, both directions     |   0.824 |         0.823 |        0.833 | 6.3 / 10.9            |
  | distilroberta, one direction       |   0.837 |         0.840 |        0.773 | 3.6 / 7.1             |

  The "both directions" AUC here is the minimum of two one-direction calls (0.912); the batched call used by the verifier gave 0.910 in round 1 (padding in a batch of two can shift scores slightly). DeBERTa's both-direction p99 on the Mac was 19.0 ms in round 1 and 15.7 ms now: run-to-run variation.

- **Only DeBERTa meets the AUC bar** (≥ about 0.88): both directions 0.912, one direction 0.918. MiniLM2 (0.865) and distilroberta (0.837) don't. One direction costs DeBERTa on freeform pairs (AUC 0.894 vs 0.924; FH @ TH 90% 45.5% vs 36.4%; n = 6 / 11). Whether one direction meets 25 ms on x86 is decided by the CI run (all three candidates, both modes, one step).
- **Two more levers in the same CI run** (maintainer request):
  - **ONNX Runtime intra-op threads:** `remicache-verifier` takes `intraOpNumThreads`; CI times DeBERTa at default, 1 and 2 threads, each in one and both directions.
  - **AVX-512 VNNI file:** DeBERTa's repo publishes `onnx/model_qint8_avx512_vnni.onnx` (87.4 MB, same licence and commit). CI times it next to the AVX2 file, prints whether the runner CPU reports `avx512_vnni` (read from `/proc/cpuinfo`), and the CI report compares the two files' dev scores on the runner. On the Mac the VNNI file's dev scores are identical to the ARM file's (max absolute difference 0.0000; 0 decision flips on guard-passed pairs at the balanced threshold). The package can select it (`preferVnni`, used only on x64 CPUs that report `avx512_vnni`); it stays off until CI shows it faster with the same scores.
- **Report thresholds:** the comparison report now shows, per row, the threshold recomputed by the rule from that file ("rule threshold", which the row's rates use) next to the registry value the package and bench use ("registry (in use)"). Until a final choice, the registry keeps DeBERTa's round-1 values and neutral 0.5 for other candidates.

## 2026-11-29 (M5 round 2: x86 results and choice)

CI run 46269381147 (commit `7b22754`, job "check (24)"). **Runner:** Intel(R) Xeon(R) 6975P-C, 2 logical cores, 8 GB, Linux 7.0.0-1018-aws, x64, **avx512_vnni: yes**, Node v24.22.3. Note: the previous run (46185795288) got a different runner type, AMD EPYC 9V74 (Azure), where DeBERTa's AVX2 file in both directions measured p99 90.0 ms vs 50.0 ms on this Intel runner. GitHub's standard x86 runners aren't one fixed machine.

- **x86 latency per call** (p50 / p99 ms, 301 calls after 10 warmup calls):

  | model (file)               |     threads | one direction   | both directions |
  | -------------------------- | ----------: | --------------- | --------------- |
  | DeBERTa (AVX2)             |     default | 18.2 / 28.2     | 31.7 / 50.0     |
  | DeBERTa (AVX2)             |           1 | 17.8 / 42.9     | 31.4 / 58.2     |
  | DeBERTa (AVX2)             |           2 | 34.5 / 65.0     | 58.7 / 100.8    |
  | **DeBERTa (AVX-512 VNNI)** | **default** | **13.1 / 17.2** | 22.3 / 30.9     |
  | DeBERTa (AVX-512 VNNI)     |           1 | 13.2 / 31.1     | 22.5 / 37.4     |
  | DeBERTa (AVX-512 VNNI)     |           2 | 28.4 / 61.0     | 46.7 / 83.8     |
  | MiniLM2-L6 (AVX2)          |     default | 16.4 / 28.5     | 29.0 / 51.6     |
  | distilroberta (AVX2)       |     default | 16.4 / 28.4     | 29.1 / 52.2     |

  Setting 1 or 2 threads never helped; 2 threads was the slowest everywhere.

- **x86 AUC on all 301 dev pairs** (scores computed on the runner): DeBERTa AVX2 one / both directions 0.917 / 0.909; DeBERTa VNNI one / both 0.918 / 0.908; MiniLM2 0.862 / 0.858; distilroberta 0.842 / 0.828. Freeform AUC on the runner: DeBERTa VNNI one direction 0.818 (Mac ARM file: 0.894; n = 6 / 11).
- **AVX2 vs VNNI on the runner:** max absolute score difference 0.2234, mean 0.0075, decision flips on guard-passed pairs at the balanced threshold: 0 reject pairs, 2 reuse pairs. Comparable to the ARM vs AVX2 differences already accepted (max 0.68), and no reject pair flips.
- **Acceptance rule applied** (p99 ≤ 25 ms on the x86 CI runner and AUC within about 0.03 of 0.910): exactly one configuration meets both, **DeBERTa-v3-xsmall, AVX-512 VNNI file, one direction, default threads** (p99 17.2 ms, AUC 0.918). No other configuration meets the latency bar (best: AVX2 one direction, 28.2 ms); MiniLM2 and distilroberta also miss the AUC bar.
- **Registry changes:** DeBERTa scores one direction by default (cached → incoming); the VNNI file is selected on x64 CPUs that report `avx512_vnni` (`preferVnni: true`), the AVX2 file otherwise; threads stay at the runtime default. New thresholds by the same rule on the Mac ARM file's one-direction dev scores: strict 0.7408, balanced 0.1180, lenient 0.0074 (round 1, both directions: 0.2514 / 0.0321 / 0.0045).
- **Open risks, recorded:**
  1. The budget was met on one runner type (Intel Xeon 6975P-C with VNNI). On x64 CPUs without VNNI the AVX2 file is used, which missed the budget here (28.2 ms) and on the AMD runner (90 ms in both directions). On the AMD runner type the VNNI file wasn't measured.
  2. Scores differ by platform: the runner's VNNI scores give a balanced rule threshold of 0.0759 vs 0.1180 on the Mac ARM file, and a lower freeform AUC (0.818 vs 0.894). Whether the Mac-set thresholds transfer to x86 can't be checked without the runner's score files, so CI now uploads them as an artifact (`verifier-scores-x86`).

## 2026-11-29 (M5 round 2: dev grid with one direction)

Same grid and presets as round 1, rerun with the round-2 verifier (DeBERTa, one direction, thresholds 0.7408 / 0.1180 / 0.0074). 70 runs from commit `c163822`, all `git_dirty: false`, 0 errors, no budget-overrun rejections in 17,540 decisions (slowest decision 80.1 ms on the Mac). Round-1 runs moved to `results/archive/m5-round1-both-directions/`. Hardware: Apple M5, 10 cores, 16 GB, macOS, Node v24.20.0.

| variant (checker alone, threshold 0)    |              true hit |          false hit |       verifier calls | checker p50 / p99 ms     |
| --------------------------------------- | --------------------: | -----------------: | -------------------: | ------------------------ |
| guards only (M4)                        |                 88.1% |               5.1% |                   0% | 0.15 / 0.66              |
| balanced = all mode                     |                 82.5% |               0.0% |                39.9% | 0.32 / 10.56             |
| all mode, low band 0.80                 |                 77.0% |               0.0% |                35.9% | 0.23 / 11.49             |
| gray, high 0.90 / 0.95 / 0.98           | 85.7% / 84.9% / 83.3% | 2.3% / 0.6% / 0.6% | 6.0% / 13.3% / 21.9% | p99 9.42 / 10.41 / 12.24 |
| gray, low 0.80, high 0.90 / 0.95 / 0.98 | 80.2% / 79.4% / 77.8% | 2.3% / 0.6% / 0.6% |  2.0% / 9.3% / 17.9% | p99 8.99 / 10.31 / 12.06 |
| strict (all mode, 0.7408)               |                 78.6% |               0.0% |                39.9% | 0.34 / 13.51             |
| lenient (gray, high 0.95, 0.0074)       |                 86.5% |               0.6% |                13.3% | 0.23 / 12.35             |

- **The default and presets don't change:** balanced stays all mode (the only 0.0% false-hit configuration besides strict); the low band still only costs true hits; gray mode still lets the 0.995-similarity time-zone swap through. Balanced: 0.0% false hits at 80% true hits (85% not reached); freeform 2/6 true hits, 0/11 false hits (unchanged from round 1).
- One direction roughly halves the Mac checker p99 (round 1, both directions: about 20.5 ms).

## 2026-11-29 (M5: x86 threshold transfer and a second runner type)

- **Runner of CI run 46272747001** (commit `51f26dc`, job "check (24)"): AMD EPYC 9V45 96-Core Processor, 2 logical cores, 8 GB, Linux 7.0.0-1020-azure, x64, **avx512_vnni: yes**, Node v24.22.3. A third runner type, after AMD EPYC 9V74 (run 46185795288) and Intel Xeon 6975P-C (run 46269381147). Per call (p50 / p99 ms, 301 calls):

  | DeBERTa file                | threads | one direction            | both directions          |
  | --------------------------- | ------: | ------------------------ | ------------------------ |
  | VNNI (selected on this CPU) | default | 9.7 / **22.7**           | 14.2 / 34.1              |
  | VNNI                        |   1 / 2 | 9.8 / 27.4, 17.8 / 41.1  | 14.5 / 35.0, 26.3 / 55.6 |
  | AVX2                        | default | 11.3 / 25.0              | 17.5 / 38.9              |
  | AVX2                        |   1 / 2 | 11.6 / 27.6, 17.9 / 53.6 | 17.8 / 49.2, 28.6 / 81.3 |

  MiniLM2 and distilroberta (AVX2, default threads): one direction p99 15.4 and 17.5 ms (they still miss the AUC bar). AVX2 vs VNNI on this runner: max score difference 0.2234, mean 0.0075, 1 reuse-pair flip at the balanced threshold, no reject-pair flips. **The chosen configuration meets the 25 ms budget here too** (22.7 ms).

- **Threshold transfer to x86** (Mac thresholds applied to this runner's VNNI one-direction dev scores, from the CI artifact `verifier-scores-x86`; guard-passed pairs of the M4 checker alone; counts out of 126 reuse and 175 reject pairs):

  | preset   | threshold | true hits Mac → x86 | false hits Mac → x86 | flips                                                                  |
  | -------- | --------: | ------------------- | -------------------- | ---------------------------------------------------------------------- |
  | strict   |    0.7408 | 99 → 98             | 0 → 0                | `unit-reuse-089451eb67` (reuse) 0.8062 → 0.7286: reuse → reject        |
  | balanced |    0.1180 | 104 → 104           | 0 → 0                | none                                                                   |
  | lenient  |    0.0074 | 108 → 109           | 1 → 1                | `comparative-reuse-560a305737` (reuse) 0.0074 → 0.0087: reject → reuse |

  **No reject pair flips at any preset**, so the Mac thresholds stay. Only reuse pairs flip: strict is one pair more conservative on x86, balanced identical, and lenient one reuse pair more permissive (a correct extra hit). The lenient pair sits on the threshold (Mac score 0.0074), which is also why the bench's lenient run counted 109 reuse hits on the Mac and this file-based count 108: a boundary pair, not a platform effect. Summary: **slightly more conservative on x86 at strict; no change in false hits anywhere.**

## 2026-11-29 (M5 final evaluation: pre-registration)

Written and committed before any test result exists. `test.jsonl` has not been opened by Claude, and no test run has been made. The run starts only after the maintainer's explicit approval.

- **Data:** dataset v0.1 (tag `dataset-v0.1`), `test` split, 329 pairs (135 reuse, 194 reject), `test.jsonl` sha256 `82cad9c4316f88f5f3ba2901de6c7e25715fa2a1f4f6adcf275e33916508d109`. The loader checks the hash against the manifest.
- **Protocol:** identical to dev: isolated mode, non-streaming, mock upstream, warmup 20 pairs, 3 timed repeats, `bench run --split test --final`. Machine: this Mac (Apple M5, 10 cores, 16 GB, macOS), so the verifier uses its ARM file. Qdrant v1.20.0 on port 6333 for LiteLLM.
- **Systems and configs** (exactly these; each with its dev threshold sweep, nothing added or dropped after seeing results):

  | system                                       | configs                                                                           |
  | -------------------------------------------- | --------------------------------------------------------------------------------- |
  | reference                                    | thresholds 0.70, 0.75, 0.80, 0.85, 0.90, 0.95                                     |
  | GPTCache 0.1.44                              | 0.70, 0.75, 0.80, 0.85, 0.90, 0.95, 0.99                                          |
  | LiteLLM 1.110.3                              | 0.70, 0.75, 0.80, 0.85, 0.90, 0.95                                                |
  | OmniRoute 3.8.54                             | default (vector cache off); vector cache on at 0.70, 0.75, 0.80, 0.85, 0.90, 0.95 |
  | reference+remicache, guards only             | 0, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95                                             |
  | reference+remicache+verifier, `strict`       | 0, 0.70–0.95 as above                                                             |
  | reference+remicache+verifier, **`balanced`** | 0, 0.70–0.95 as above                                                             |
  | reference+remicache+verifier, `lenient`      | 0, 0.70–0.95 as above                                                             |

  Checker and verifier exactly as committed: `remicache-verifier` `nli-deberta-xsmall`, one direction, thresholds strict 0.7408 / balanced 0.1180 / lenient 0.0074; presets as in `packages/remicache/src/presets.ts`. No ablations and no mode/band grid on test.

- **Headline configuration:** `reference+remicache+verifier` at the **`balanced`** preset.
- **Headline metrics:** false hit rate at 80%, 85% and 90% true hits (interpolated over each system's threshold sweep), **overall and wording-only**, plus **templated vs freeform** true and false hit rates. Everything else in the report (per category, latency, context/params, other presets) is secondary. "Not reached" is reported as such, not extrapolated.
- **Determinism:** every pair records its hit decision for every repeat (`hit_repeats`). Any pair whose decision differs across repeats is counted as an error (not a hit) and listed with its per-repeat decisions in the report section "Pair errors and repeat disagreements".
- **No test run is discarded.** Every result file written with `--final` is kept and committed. The report lists every test result file (not only the latest per configuration). If a run aborts (for example a sidecar crash), its partial output and the cause are logged here, and the rerun is added next to it, not in its place.
- **Order and commits:** a detached runner (log under `.cache/`) runs the checker configurations first, then reference, GPTCache, OmniRoute, LiteLLM, committing each system's results before the next starts so every result records a clean tree.
- **Afterwards:** this file logs that test results were viewed, with the date. No threshold, preset, rule, model or word list is changed in response to test results; any later change is a new version, evaluated on new data.

## 2026-11-30 (M5 final evaluation: run and results viewed)

- **Smoke test before the run:** GPTCache and LiteLLM, 10 dev pairs each, one threshold, through the real sidecars: 0 errors. The first attempt was stopped by the maintainer mid-call; the rerun (detached) passed. Dev only, nothing written under `--final`.
- **Final run:** `.cache/m5-final.sh`, started 2026-11-30T15:25:01Z from c59caa5 (the pre-registration commit), finished 19:25:12Z. Every configuration in the pre-registration ran, in the pre-registered order, nothing added or dropped. Commits: guards only 0f55edd, strict 05d90a1, balanced 6f28cbb, lenient 41d6d3f, reference 4e63489, GPTCache 4de19cb, OmniRoute 22fcedc, LiteLLM a2c88ef.
- **Integrity:** 54 result files. Every one has `git_dirty: false`, 329 of 329 pairs run, the frozen `test.jsonl` hash, 0 errors and **0 repeat disagreements**. **No run aborted or failed; no rerun was needed, so no file was discarded or replaced.**
- **Test results viewed** by Claude on 2026-11-30 (log lines during the run) and 2026-12-01 (generated report `results/report-test.md`). Per-category true hits of the checker were read once, in aggregate, to describe the result; no individual test pair was opened.
- **Result versus dev:** the checker transfers much worse than on dev for true hits. Guards only, alone: dev 88.1% → test 71.9% true hits (false hits 5.1% → 7.7%). Balanced, alone: dev 82.5% → test 66.7% (false hits 0.0% → 0.0%). The drop is in the guards (the verifier turned only 7 test reuse pairs into rejects); the worst-hit categories are paraphrase (10/20), temporal (3/9), context (2/6) and comparative (7/12). This is the expected signature of guards developed against the dev split. As pre-registered, nothing is changed in response; improvements go into a new version evaluated on new data.
- **Observation:** OmniRoute miss latency has tail outliers of about 9–29 s (p99 of misses in four of its seven runs), as on dev: its default rate limiter, not cache overhead. Hit decisions are unaffected.

## 2026-12-01 (M5 final results accepted)

The maintainer accepted the final test results as they are: nothing in the checker, the thresholds or the dataset changes for v0.1. The write-up was added to `results/report-test.md` (hand-written sections above the unchanged generated report) and to STATUS.md. It covers the headline; one-sided 95% Clopper-Pearson upper bounds for every 0% false hit result; an equal-true-hit comparison labelled exploratory; the aggregate dev → test gap; limitations; and v0.2 goals. Test results were viewed again for it, in aggregate only, with no individual pair opened. Prettier had not changed the generated report: it matches a fresh generation byte for byte.

## 2026-12-03 (M6: crowded-cache mode, implementation and sizing)

Plan approved 2026-12-01 with changes:

- "Realistic mode" is renamed **crowded-cache mode** everywhere (`--mode crowded`, report, docs). Older entries above keep the old name as written.
- **No dollar cost estimate.** The report gives "upstream calls avoided" with the adversarial-pairs caveat. Real-traffic replay with judged hits is a v0.2 goal (STATUS.md).
- **Licences:** Dolly 15k is CC BY-SA 3.0, which conflicts with the dataset's CC-BY-4.0, so nothing derived from it is committed. A pinned download and build script (`node datasets/dist/crowded.js easy`) rebuilds the easy distractors locally. oasst1 (Apache-2.0) is permissive but handled the same way. Both are recorded in `datasets/LICENSES.md`.
- OmniRoute's rate limiter is **off in crowded-cache mode only**, via `requestQueue.autoEnableApiKeyProviders: false`. The probe for this: 130 sequential misses took 123.5 s with the limiter on (p50 350 ms, one 39.5 s stall) and 1.0 s with it off. OmniRoute's miss latency is not compared in this mode.
- **Top-3 candidates:** a labelled extra for `balanced` only. Nearest-only stays the primary result.
- **Split:** develop on dev, then one pre-registered final run on test with the frozen v0.1 system.

Deviations found while building, decided by Claude:

- **Hard distractors are few:** 48 for dev and 55 for test, not about 1,000. Most seed templates have one slot, and their one-slot changes are already pair sides. To keep in-domain competition, a third kind was added: **in-domain distractors**, the pair sides of the other split (426 unique texts for dev). They match the dataset's domains and style, and the near-duplicate split rule keeps them below 0.9 similarity to this split. These are our own data, and no labels or outcomes of the other split are used. On dev runs this sends test request texts to the systems as cache entries; nothing is tuned in M6.
- **"Equivalent" hits:** the same request can be the A side of one pair and the B side of another (a seed's base text). A B answered from an entry whose request is B itself, or from an entry the dataset labels `reuse` for B, got a right answer. It is classified `equivalent` and counted as right. Without this class, the first reference probe miscounted 68 right answers as wrong-entry hits.
- **Absorbed preload entries:** a preload request the cache already answers from an earlier entry adds no entry of its own. Counts are recorded per run. This is real cache behaviour and is the same procedure for every system.
- **Settle:** LiteLLM and OmniRoute get their 300 ms untimed settle after every preload and B request, as in isolated mode. Otherwise asynchronous cache writes would make preloads nondeterministic.

**Measured preload speed** (dev, 5,000 entries: 230 A sides, 48 hard, 426 in-domain, 4,296 easy; 1 repeat; this Mac: Apple M5, 10 cores, 16 GB, Node v24.20.0). These sizing runs are in `.cache/crowded-speed/` and are not results:

| system                             | preload | per entry | whole run | absorbed (A sides) |
| ---------------------------------- | ------: | --------: | --------: | -----------------: |
| reference+remicache `balanced`, t0 |    33 s |      7 ms |      36 s |           190 (47) |
| GPTCache, 0.80                     |   967 s |    0.19 s |   1,027 s |           717 (93) |
| OmniRoute, 0.80                    | 1,641 s |    0.33 s |   1,739 s |            109 (7) |
| LiteLLM, 0.80                      | 1,687 s |    0.34 s |   1,785 s |          649 (107) |

The first LiteLLM sizing attempt (2026-11-30) died without output while Qdrant went down. It was rerun on 2026-12-03 after the maintainer restarted Qdrant.

**Final size: 2,000 entries, 3 repeats.** The pre-registered set has 10 external configurations (GPTCache 3, LiteLLM 3, OmniRoute 4), costing about 2.9 s per entry per repeat in total plus about 15 minutes of B sides per repeat. With 3 repeats (the same determinism check as before), about 6 hours allows about 2,000 entries: an estimated 5.8 hours. 5,000 entries would fit only with 1 repeat, which drops the repeat-disagreement check. The minimum size is about 700 (dev) to 760 (test) for A sides plus hard and in-domain distractors, so 2,000 leaves room for about 1,200–1,300 easy distractors.

## 2026-12-05 (M6 crowded-cache dev runs done)

- **Dev run:** `.cache/m6-dev.sh`, 2,000 entries, 3 repeats, seed 20261201, started 2026-12-03T15:38Z from df9fb81. 19 result files (17 primary configurations plus the 2 top-3 extras), each with `git_dirty: false`, **0 errors and 0 repeat disagreements**. Report: `results/report-crowded.md`.
- **LiteLLM aborted once:** the runner died silently about 2026-12-03T19:27Z, right after OmniRoute finished, because Docker (and with it Qdrant) had stopped. It wrote no LiteLLM result file, so nothing was discarded. After the maintainer restarted Docker, LiteLLM alone was rerun on 2026-12-04 from ff0c885 (`.cache/m6-dev-litellm.sh`, same settings). The final runner now checks Qdrant before the LiteLLM step and stops with a logged message if it is down.
- **Measured run time on dev:** RemiCache configurations and reference about 30 s each; GPTCache about 24 min per threshold; OmniRoute and LiteLLM about 38–39 min per threshold. Whole set about 5.8 h of run time (15:38–19:27Z, then LiteLLM 16:46–18:43Z) (preload per repeat: GPTCache 381–455 s, OmniRoute 644–667 s, LiteLLM 673–680 s; this Mac: Apple M5, 10 cores, 16 GB, Node v24.20.0).
- **Report fix (text only):** in crowded-cache mode the OmniRoute system note said its rate limiter was "left on", copied from isolated mode. It now says the limiter is off in this mode. The OmniRoute `isolation` config text said "cache key per pair". The key is in fact renewed on every `reset()`, so it is per repeat in crowded-cache mode, as intended. The text now says so for new runs. Dev result files keep the old text, and their results are unaffected.
- **Dev results** (the dev numbers are not headline results): `balanced` nearest-only has 75.4% true hits, 0.6% false hits and 2.0% wrong-entry hits at threshold 0, and 73.8% / 0.0% / 1.3% at 0.80. The external systems' swept thresholds give 23.8–58.7% true hits with 26.9–80.0% false hits, and OmniRoute's default (vector cache off) gives 46.8% / 0.0%. No system reaches 80% true hits, so the operating-point columns are all "not reached". The top-3 extra raises true hits (81.0% at t0) and false hits (2.3%). Nothing was tuned on these results: the checker, presets, thresholds and dataset are the frozen v0.1.

## 2026-12-05 (M6 crowded-cache final evaluation: pre-registration)

Written and committed before any crowded-cache test result exists. No crowded-cache run has been made on test. The run starts only after the maintainer's explicit approval.

**Amended on 2026-12-05 (next entry): new bench commit, and a classification method for wrong-entry hits. Where the two differ, the amendment applies.**

- **System:** the frozen v0.1 checker and `remicache-verifier` exactly as in the M5 final run (balanced threshold 0.1180, one direction). The bench code is this commit. The only changes since the dev runs are report text and a config description, which don't affect any decision.
- **Data:** dataset v0.1, `test` split, 329 pairs, `test.jsonl` sha256 `82cad9c4316f88f5f3ba2901de6c7e25715fa2a1f4f6adcf275e33916508d109`.
- **Cache:** 2,000 entries, preload seed 20261201 (B order seed 20261202). It contains every unique test A side; all hard distractors from `datasets/crowded/v0.1/hard-test.jsonl` (55, sha256 `b366e2ead85c9172f35668678d61c471fc5a35b0bf348f14d9a67f9040235bbe`); all in-domain distractors, which are the **dev pair sides** (`dev.jsonl` sha256 `1efe2512aea21a04c2971d5be0b1051621e576eba0f4aad90358050cf01ed572`); and easy distractors up to 2,000 from the locally built `easy.jsonl` (sha256 `77d5f40dcdd3471d4c09bc32fb97815365a84768787fd485b9f1b8e3b9d05d8e`). The runner records the composition and these hashes in every result file.
- **Protocol:** identical to dev: `--mode crowded --split test --final --cache-size 2000 --repeats 3`, non-streaming, mock upstream, no warmup, 300 ms untimed settle for LiteLLM and OmniRoute, OmniRoute's rate limiter off. Machine: this Mac (Apple M5, 10 cores, 16 GB), Qdrant v1.20.0 for LiteLLM.
- **Configurations** (exactly the dev set, 19 runs, nothing added or dropped after seeing results):

  | system                                         | thresholds                                   |
  | ---------------------------------------------- | -------------------------------------------- |
  | reference+remicache, guards only               | 0, 0.80                                      |
  | reference+remicache+verifier **`balanced`**    | 0, 0.80                                      |
  | reference+remicache+verifier `balanced`, top-3 | 0, 0.80 (labelled extra)                     |
  | reference                                      | 0.80, 0.90, 0.95                             |
  | GPTCache 0.1.44                                | 0.80, 0.90, 0.95                             |
  | OmniRoute 3.8.54                               | default (vector cache off), 0.80, 0.90, 0.95 |
  | LiteLLM 1.110.3                                | 0.80, 0.90, 0.95                             |

- **Headline:** `reference+remicache+verifier` at `balanced`, **nearest-only**, at thresholds 0 and 0.80. The headline metrics are **true hit rate, false hit rate and wrong-entry hit rate**, with 95% bootstrap intervals, and with a one-sided 95% Clopper-Pearson upper bound for any 0% result. **Upstream calls avoided** is reported with the adversarial-pairs caveat, and with no dollar figure. Each external system is compared through its full threshold row, not through one chosen point. Operating points are reported if reached and "not reached" otherwise, never extrapolated.
- **Top-3** is reported only in its labelled extra section, against nearest-only. It is not the primary result.
- **Secondary:** precision, equivalent-entry hits, absorbed preload entries, per-category and templated/freeform splits, and latency (OmniRoute miss latency is not shown in this mode).
- **Determinism and integrity:** any class disagreement across the 3 repeats counts as an error and is listed. **No test run is discarded.** If a run aborts (for example Qdrant down), its log and cause go here, and the rerun of that system is added next to it, from the same commit and with the same settings.
- **Order and commits:** `.cache/m6-final.sh` runs the same order as dev, committing each system before the next. It takes about 5.8 h. Qdrant must stay up throughout.
- **Afterwards:** this file logs when the test results were viewed. Nothing is changed in response to them; any change is a new version, evaluated on new data.

## 2026-12-05 (M6: three dev checks requested before the test run)

The maintainer asked for three checks on dev before approving the test run. Nothing in the checker, presets, thresholds or dataset changed.

**1. OmniRoute (dev result files plus OmniRoute 3.8.54 source, `open-sse/services/cache/semanticCacheManager.ts` and `open-sse/handlers/chatCore/semanticCache.ts`). No adapter bug was found, and OmniRoute was not rerun.**

- **(a) Why the default config gets 46.8% true hits and 40.9% upstream calls avoided.** With the vector cache off, only OmniRoute's exact-match layer runs. It hashes the model, the messages, `temperature` and `top_p` (missing values count as 0 and 1), plus the adapter's cache key. Its 123 hits break down as follows:
  - 120 are `equivalent`: B's exact request was already cached. In 108 of them it was preloaded as another pair's A side. The dataset reuses a seed's base text as the A side of one pair and the B side of another, and **109 of the 301 dev B requests have an exact copy among the preloaded A sides**. The other 12 repeated an earlier B.
  - 3 are `own`: `params` reuse pairs whose only difference is an explicit `top_p: 1`, which OmniRoute treats as identical to no `top_p`. That is correct.
  - There are 0 wrong answers.

  So these are exact repeats of identical requests, right answers that any exact cache would also give. They are a property of the dataset in crowded-cache mode, not a sign that reworded requests were matched. The report write-up will state the share of B requests that have an exact copy in the cache.

- **(b) Why turning the vector cache on lowers true hits to 24–29%.** `lookup()` tries the exact hash first and the vector search second. A request answered from the cache is not stored. So when a preloaded request is absorbed (answered from an earlier, similar entry), its exact copy never enters the cache. When the identical B arrives later, the exact layer misses and the vector search serves the nearest entry, which is often a different request. At 0.80, 92 preload requests were absorbed, 26 of them A sides. 59 B requests whose exact copy had been preloaded got a wrong-entry hit, and 52 reuse pairs in total were served the wrong entry. Every system shows the same absorption effect (absorbed counts are in the report), so it is the same procedure for all of them.
- **Adapter checked:** the `x-omniroute-cache-key` is renewed on each `reset()`. That is once per repeat in crowded-cache mode, so all entries of a repeat share one vector cache. `DELETE /api/cache` runs on every reset. Request bodies are sent as built (only the model gets the provider prefix). Every OmniRoute run had identical absorbed counts in all 3 repeats and no class disagreements.

**2. Wrong-entry hits and false hits of `balanced`, nearest-only, on dev.** `balanced` was rerun on dev at c277204 so that each hit records its serving entry (`hit_source`, new). The rates are identical to the first run (75.4/0.6/2.0% and 73.8/0.0/1.3%). All 6 wrong-entry hits at threshold 0 were served from A sides of other dev pairs:

| pair (label)                                          | B                                                   | served entry                           | class                                    |
| ----------------------------------------------------- | --------------------------------------------------- | -------------------------------------- | ---------------------------------------- |
| comparative-reject-91c6439f4c (reject, **false hit**) | sort strings in Python in ascending order           | sort strings from Z to A               | genuinely wrong (label-linked reject)    |
| comparative-reuse-560a305737 (reuse)                  | … in reverse alphabetical order                     | … from Z to A                          | arguably equivalent (label-linked reuse) |
| comparative-reuse-75ddf74fa4 (reuse)                  | peak price of Bitcoin in 2021                       | Bitcoin's peak price in 2021           | arguably equivalent (label-linked reuse) |
| number-reuse-77ed3f1508 (reuse)                       | budget for 50 thousand rupees                       | budget for ₹50k                        | arguably equivalent (label-linked reuse) |
| params-reuse-3dc217c8ee (reuse)                       | 1.5-ton inverter AC or non-inverter AC (`top_p: 1`) | non-inverter AC or 1.5-ton inverter AC | arguably equivalent (label-linked reuse) |
| unit-reuse-a9aae48482 (reuse)                         | weigh 60 kilograms                                  | weigh sixty kg                         | arguably equivalent (label-linked reuse) |

**Counts:**

- Threshold 0: 6 wrong-entry hits. 1 is genuinely wrong (the only false hit) and 5 are arguably equivalent.
- Threshold 0.80: 4 wrong-entry hits, all arguably equivalent (the last four above), and 0 false hits.

The automatic label-linked rule (below) and a manual reading agree on all 6. On dev no reject pair falls inside a reuse group, so the rule is consistent; the largest group has 6 requests. Nothing in the checker changed.

**3. Dry run of `.cache/m6-final.sh`.** The script now takes overrides for a dry run (`SPLIT_ARGS`, `SIZE`, `REPEATS`, `EXTRA`, `OUT`, `COMMIT`); with none set it runs the pre-registered test run.

- **Run:** dev, `--limit 20`, cache 600 (19 A sides, 48 hard, 426 in-domain, 107 easy), 1 repeat, output to a scratch directory, no commits.
- **Result:** all 19 configurations ran in order with 0 errors and the script exited 0 (2026-12-05T06:52–07:23Z, at 54465e8). The Qdrant check passed before LiteLLM. Pointed at a closed port, it printed `QDRANT DOWN … stopping` and exited 1.
- **Change:** to make the subset possible, `--limit` (smoke tests) is now allowed in crowded-cache mode. The cache is then composed from the subset's A sides. The test run doesn't use `--limit`.

## 2026-12-05 (M6 crowded-cache final evaluation: pre-registration amended)

This amends the pre-registration above. It was written before any crowded-cache test result exists.

- **Bench code:** this entry's commit. Since the first pre-registration it adds `hit_source` to crowded-cache outcomes (c277204) and allows `--limit` in crowded-cache mode (54465e8). Neither changes any hit decision or metric, as the identical `balanced` dev rerun shows.
- **Wrong-entry hit classification**, applied to the test run's wrong-entry hits in the same way as on dev:
  1. **Label-linked (automatic).** Group the test split's requests by its `reuse` labels: union every reuse pair's A and B, comparing canonical requests. If a wrong-entry hit's serving entry (`hit_source`) is in B's group, it is **arguably equivalent (label-linked reuse)**. If a `reject` pair joins the two groups, it is **genuinely wrong (label-linked reject)**. Otherwise it is **unlinked**. Before classifying, check that no reject pair falls inside a reuse group; any that does is reported as a label conflict and its hits are classified by hand.
  2. **Unlinked hits of the headline configuration** (`balanced`, nearest-only, thresholds 0 and 0.80) and of the top-3 extra are judged by hand, one at a time. A hit is arguably equivalent only if any correct answer to the served request is also a correct answer to B: the same task, the same values and entities, and the same output format. Otherwise it is genuinely wrong, and **when unsure it is genuinely wrong**. Each one is listed with B and the served request. An in-domain serving entry is a dev pair side, so its text may be shown.
  3. For the external systems and reference, only the automatic counts are reported (label-linked reuse / label-linked reject / unlinked), because there are hundreds of hits.
  4. The measured false hit and wrong-entry hit rates stay the headline. The classification is reported next to them and does not change them.
- **Also reported:** the share of test B requests with an exact copy among the preloaded entries, as context for every system's true hit rate.
- **Everything else is unchanged:** the 19 configurations, 2,000 entries, 3 repeats, seed 20261201, distractor files and hashes, headline, integrity and no-discard rules, and order. The run is `.cache/m6-final.sh` with no overrides.

## 2026-12-06 (M6 crowded-cache final evaluation: run, abort, results viewed)

- **Approval:** the maintainer explicitly approved the run on 2026-12-05 ("run .cache/m6-final.sh with no overrides, exactly as pre-registered in f30f124").
- **Run:** `.cache/m6-final.sh` started 2026-12-05T08:47Z from f30f124. Guards only (2db98cd), `balanced` (5037c81), top-3 extra (4b001d9) and reference (6cf34ee) finished and were committed.
- **Abort:** the GPTCache step started at 08:55:14Z. The Mac rebooted at 15:52 IST (10:22Z), which killed the runner before any GPTCache result file was written. Nothing partial was produced, so nothing was discarded. The log line is in `.cache/m6-final.log`.
- **Resumed run:** after the reboot, GPTCache, OmniRoute and LiteLLM ran exactly as pre-registered (`.cache/m6-final-resume.sh`, the same script without the four finished steps, wrapped in `caffeinate -i` to block idle sleep). It started 2026-12-06T07:21Z from 6cf34ee, whose code is the same as f30f124 (only result commits in between), and finished at 13:07Z. Commits: GPTCache ae8860c, OmniRoute 2fdb4a1, LiteLLM 72ecf82.
- **Integrity:** 19 test result files, each with `git_dirty: false`, 329 of 329 pairs, the frozen `test.jsonl` hash, the pre-registered composition (253 A, 55 hard, 382 in-domain, 1,310 easy) and distractor hashes, **0 errors and 0 repeat disagreements**.
- **Test results viewed** by Claude on 2026-12-06: the log lines, the generated report and the pre-registered wrong-entry classification. The classification opened the individual wrong-entry hits of `balanced` and the top-3 extra, with their B requests and served entries, as the pre-registration requires. Written up in `results/report-crowded-test.md`, hand-written sections 1–4 above the generated report.
- **Headline (`balanced`, nearest-only):**
  - Threshold 0: 64.4% true hits (87/135), 0.0% false hits (0/194, upper bound 1.5%), 2.1% wrong-entry hits (7/329). Of the 7, **2 are genuinely wrong**: two `reuse` B requests asking to reverse a string were served the "sort strings in reverse alphabetical order" answer, so the false hit rate doesn't count them.
  - Threshold 0.80: 63.7% (86/135), 0.0% (0/194, upper bound 1.5%), 1.8% (6/329), all 6 arguably equivalent.
  - Upstream calls avoided: 47.7% and 47.1%. Exact-copy share: 104 of 329 test B requests.
  - Nothing is changed in response to these results.

## 2026-12-06 (M7: release plan, package names)

M7 plan approved by the maintainer with these decisions:

- **Unscoped package names:** `@remicache/verifier` is renamed **`remicache-verifier`**. All three packages (`remicache`, `remicache-bench`, `remicache-verifier`) will be published unscoped from the maintainer's existing npm account, which also owns `remimem`. No npm org is created. The rename is applied everywhere: package.json files, imports, docs, reports, this file and LICENSES.md. CI didn't reference the name. **Saved result files (`results/*.json`) keep the old name in their recorded config**, because they are run records. Reports regenerated from them now print the new name (checked: identical to the renamed reports apart from the name).
- **Version** 0.1.0 for all three packages.
- **Secrets scan** with gitleaks (Homebrew) approved.
- Nothing is published until the maintainer approves. Repo visibility and any history rewrite are the maintainer's decisions.

## 2026-12-06 (M7: README charts)

- The threshold-curve charts now show **RemiCache `balanced` (with the verifier)** as a sixth series, beside RemiCache guards only, reference, GPTCache, LiteLLM and OmniRoute (vector cache on). The strict and lenient presets and OmniRoute's default config remain in the tables only.
- **Colours:** the dataviz reference palette, slots 1–6 (blue, orange, aqua, yellow, magenta, green), with the reference surfaces and inks. These replace an older revision of the same palette's first 5 slots. Checked with the skill's `validate_palette.js` on adjacent pairs, which applies to line charts:
  - **light** (surface #ffffff): all checks pass. Worst CVD ΔE is 11.8, worst normal-vision ΔE 20.5. Four slots are below 3:1 contrast, so the relief rule applies: every series has a direct label and a legend, and the reports carry the full tables.
  - **dark** (surface #191919): all checks pass, including contrast. Worst CVD ΔE is 10.1, worst normal-vision ΔE 21.1.
- **Chart-only display names:** "RemiCache guards" and "RemiCache balanced", because the legend column is narrow. Labels placed to the right of a series now start after its rightmost point.
- **Charts regenerated** for dev and test, isolated and crowded-cache mode. The test reports' hand-written sections are untouched: the generated report went to a temporary path.
- **Checked by eye:** rendered and inspected in dark mode; light mode was not rendered.

## 2026-12-06 (M7: packaging and dry-run publish)

- **Version 0.1.0** for `remicache`, `remicache-verifier` and `remicache-bench`. Each package now has its own README (absolute GitHub links, so they work on npm), a LICENSE copy, keywords and repository fields. `.tsbuildinfo` and source maps are excluded: the maps pointed at `src/` files that aren't shipped.
- **`remicache-bench` bundles the frozen dataset.** `prepack` copies `datasets/build/v0.1` and `datasets/crowded/v0.1` (the hard distractors) into the package's `data/`, which is gitignored. The CLI falls back to the bundled copy when `datasets/…` doesn't exist in the current folder, so an npm install can run without a clone. Inside a clone nothing changes. Licence field: `(MIT AND CC-BY-4.0)`. The easy distractors (Dolly 15k, oasst1) are never bundled. External systems still need a clone.
- **Tarballs** (`pnpm pack`, which resolves `workspace:` versions to 0.1.0):

  | package            | files |   packed | unpacked |
  | ------------------ | ----: | -------: | -------: |
  | remicache          |    49 | 207.3 kB | 695.0 kB |
  | remicache-verifier |     9 |   5.9 kB |  17.2 kB |
  | remicache-bench    |    56 |  87.8 kB | 587.5 kB |

  `remicache` has no dependencies. None of the packages contains test files, `.cache` or private files.

- **Clean-folder installs** from the tarballs, each in an empty folder:
  - `remicache`: number change rejected, polite rewording reused, missing temperature rejected.
  - `remicache-verifier`: model downloaded to a fresh folder (105 MB on disk), loaded in 11.3 s; a paraphrase is reused at the verifier stage with the same score as in the repo.
  - `remicache-bench`: `--help`; a 20-pair dev run of reference and reference+remicache from the bundled data; `report`; a test run without `--final` is refused.
- **Dry-run publish:** `pnpm publish --dry-run` and `npm publish <tarball> --dry-run` are clean. The only warning is "not logged in". The names were still free on 2026-12-06. Publish order: `remicache`, then `remicache-verifier`, then `remicache-bench`, because each depends on the ones before. **Nothing is published.**

## 2026-12-06 (M7: release prep and release workflow)

- **Maintainer review:** the maintainer checked the 7 hand-judged crowded-cache wrong-entry hits and agreed with all of them. Recorded in `results/report-crowded-test.md`. Blog and outreach drafts approved; outreach is not filed.
- **Charts in light mode:** rendered and checked. An end label could sit on its own line where the series came back to the label's height further left. Placement now avoids only the points near the label's height. Dev and test charts regenerated; the test reports' hand-written sections are untouched.
- **Dataset licence in the bench package:** `packages/remicache-bench/DATA-LICENSE.md` gives the CC BY 4.0 notice and attribution for the bundled dataset files, which are unmodified. It is in the tarball next to the MIT `LICENSE`.
- **Outreach drafts** link to https://github.com/JaswanthRemiel/remicache. They are to be sent only once the repo is public.
- **CHANGELOG.md** with a 0.1.0 entry, and longer release notes in `docs/release-notes-v0.1.0.md`.
- **Release workflow** (`.github/workflows/release.yml`), following npm's trusted-publishing docs (checked 2026-12-06): npm CLI 11.5.1 or later, `id-token: write`, GitHub-hosted runners, and provenance added automatically for a public repo and package.
  - It runs on `v*.*.*` tags.
  - A read-only `verify` job checks that the tag matches all three versions and has a CHANGELOG section. It then runs a frozen install, lint, typecheck, test, build and pack, and checks the tarballs: no tests, no `.cache`, no `workspace:` versions, and zero dependencies for `remicache`.
  - The `publish` job runs in the `npm-release` environment with `contents: write` and `id-token: write` only. It publishes in order, skips versions already on npm, and creates the GitHub release from the CHANGELOG section.
  - Every action is pinned to a full commit SHA.
- **Deviation from "publish with pnpm":** npm's docs cover OIDC publishing only for the npm CLI. So the workflow packs with `pnpm pack`, which resolves workspace versions, and publishes the checked tarballs with `npm publish <tarball>`. The manual v0.1.0 publish uses `pnpm publish`.
- **Checked locally:** the YAML parses; the tag guard accepts v0.1.0 and rejects v0.1.1; the CHANGELOG extraction gives the 0.1.0 section; the npm version check upgrades for 10.9.2 and 11.5.0 and passes 11.5.1 and later; the tarball checks pass on freshly packed 0.1.0 tarballs. **The workflow has not been run.**

## 2026-12-06 (M7: release workflow changes after review)

- **Tagged commit must be on `main`:** the `verify` job now fails unless the tagged commit is an ancestor of `origin/main`. `origin/main` is fetched by the checkout itself (`fetch-depth: 0`), because with `persist-credentials: false` a later `git fetch` would have no credentials while the repo is private.
- **npm pinned:** if the runner's npm is older than 11.5.1, the workflow installs exactly `npm@11.19.0` (exists on the registry, and is the version used locally), not `npm@11`.
- The publish job's checkout already had `persist-credentials: false`. RELEASING.md now spells out the environment's tag-only deployment rule (`v*.*.*`, no branch rules).
- **Checked locally:** the YAML parses and every action is still pinned to a SHA. In a scratch clone, the ancestor check passes `origin/main`, an annotated tag on it and an older commit on it, and fails a commit off `main`. The tag guard, the tarball checks, lint, typecheck and tests (321) pass. The workflow has not been run.

## 2026-12-06 (v0.1.1 prepared)

- v0.1.0 is on npm for all three packages (published by the maintainer, tag `v0.1.0` at b80060f).
- **v0.1.1:** all three packages bumped to 0.1.1, with a CHANGELOG entry. Nothing changed in the packages' code, bundled data or READMEs since 0.1.0, so the entry says so; the only fix is repo docs (the checklist and STATUS now record the 0.1.0 publish).
- **Checks:** frozen install (lockfile unchanged), lint, typecheck, tests (321), build. The workflow's tag guard passes for v0.1.1, the CHANGELOG extraction gives the 0.1.1 section, and the tarball checks pass on 0.1.1 tarballs (workspace versions resolve to 0.1.1, `remicache` has zero dependencies). No tag or push by Claude.

## 2026-12-06 (release workflow: first run failed, fixed)

- **First run (v0.1.1 tag):** `verify` passed; `publish` failed at the first package before anything was published. npm read `pack/remicache-0.1.1.tgz` as the GitHub shorthand `pack/remicache-0.1.1.tgz` and tried `git ls-remote ssh://git@github.com/pack/...`.
- **Fix:** publish `./pack/<file>.tgz`. Reproduced locally with `npm publish --dry-run` (the old path gives the same git error; the `./` path publishes as remicache 0.1.1 in dry-run). The OIDC exchange itself is still untested, because the run failed before reaching it.
- Nothing is on npm at 0.1.1 and no GitHub release was created. The CHANGELOG's 0.1.1 entry now mentions the fix.

## 2026-12-06 (website in web-app/)

- **What:** the RemiCache website (landing page and docs) for remicache.remiel.in, in `web-app/`, modelled on remimem.remiel.in.
- **Maintainer's choices:**
  - the same stack as remimem: Next.js and Fumadocs on Cloudflare Workers via OpenNext (confirmed from remimem's response headers and CSS);
  - landing page plus docs;
  - its own theme, Janus, god of doorways: three gates (policy, context, structure) and a bolt (the verifier, which can only lock);
  - remimem's fonts and layout, with its own accent;
  - domain remicache.remiel.in;
  - Cloudflare Workers Builds with build watch paths.
- **Look:** dark only, like remimem. Fonts are Inter, JetBrains Mono and Geist Pixel Square. The palette is tinted bronze, after the Roman coins that showed Janus. Contrast checked: white on the brand colour 6.5:1, body text 17:1, muted text 9:1. Text on bronze is never below 85% white, because 75% white gave 4.4:1.
- **Content rules:**
  - every number comes from the README and the `results/` reports;
  - every example pair and verdict was produced by `remicache` 0.1.1 with default options;
  - the 46–64% comparison is labelled exploratory.
- **Single sources:** `web-app/scripts/sync-content.mjs` builds the changelog page from `CHANGELOG.md` and copies the two test-split charts with their dark palette applied. Both outputs are gitignored.
- **Isolation, so the site doesn't trigger unrelated work:**
  - `web-app/` has its own lockfile and `pnpm-workspace.yaml`, outside the packages workspace;
  - the root eslint and prettier configs ignore it;
  - `ci.yml` has `paths-ignore: ['web-app/**']` for both push and pull_request;
  - Cloudflare should watch only `web-app/*`, `CHANGELOG.md` and `results/charts/*`, with non-production branch builds off (setup in `web-app/README.md`);
  - the release workflow (tags only) and the npm tarballs (`files` lists) are unaffected.
- **Checked:**
  - `next build` passes and prerenders all pages;
  - `types:check` passes;
  - the OpenNext build works, and on local workerd every page, `/api/search`, `/llms.txt`, the OG images and the 404 page respond correctly;
  - the staged files have no gitleaks findings;
  - root lint, typecheck and tests pass.
  - **Not done:** a visual check. Headless Brave wouldn't produce screenshots here.
- **Install size:** about 0.9 GB on disk in `web-app/node_modules` (gitignored): Next.js, its SWC binary, workerd and wrangler.
