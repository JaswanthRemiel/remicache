# Project status and handoff

Last updated: 2026-11-28. A fresh session should be able to continue from this file alone, using
the pointers below for detail.

## Where things stand

- **Done:** M0 (scaffold), M1 (dataset), M2 (runner, reference cache, report), M3 (external
  baselines, rerun on the frozen dataset). Dataset **v0.1 is frozen** (git tag `dataset-v0.1`).
- **Next:** M4, checker v0.1 (policy gate, context guard, structural guards). **Not started.** It
  starts only when the maintainer says so.
- Nothing is pushed by Claude. The maintainer pushes (`git push`, plus `git push origin
dataset-v0.1` for the tag) and shares the CI result.

## Read these first

| file                    | what it holds                                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `SPEC.md`               | The maintainer's private brief and source of truth: scope, milestones, acceptance criteria. Local only, gitignored, **never commit it**. |
| `docs/DECISIONS.md`     | Dated log of every decision and why, in order. Later entries supersede earlier ones.                                                     |
| `datasets/DATASHEET.md` | Dataset composition, label definitions, provenance, both audits, limitations, frozen hashes.                                             |
| `docs/METHODOLOGY.md`   | Protocol, systems and their configs, metrics, fairness rules.                                                                            |
| `results/report.md`     | Generated report of the current dev results (`corepack pnpm bench report`).                                                              |

## Working agreement (from the maintainer)

- One milestone at a time. Stop after each for review, and commit at each milestone.
- Never invent numbers: every number comes from a saved run.
- **Never tune on test.** During M4–M5 only `dev` is used. Don't open `test.jsonl` or per-pair test
  outcomes until the final evaluation run (`bench run --split test --final`). Log every time test
  results are viewed in `docs/DECISIONS.md`.
- The `remicache` checker package must never import generator code, seed markup, perturbation
  metadata or the bench (enforced by `packages/remicache/src/isolation.test.ts`).
- Ask before downloads over ~500 MB or any paid API use. Check licenses (`datasets/LICENSES.md`).
- Be fair and neutral toward the tested tools: describe their restrictions as design choices.
- Don't push. Don't commit `SPEC.md`, `.env` or secrets. Keep the maintainer's email private.

## Repository map

| path                                    | contents                                                                                                                                                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/remicache`                    | The checker (M4+). Currently an empty shell plus the isolation test. Must stay lightweight.                                                                                            |
| `packages/remicache-bench`              | npm `remicache-bench`: dataset schema and validator, runner, metrics, report, mock upstream, reference cache, embedder and embeddings endpoint, system adapters (`src/systems/`), CLI. |
| `datasets/`                             | Private workspace package: generators, seeds, freeform pairs, build, validator, blind-audit tool, `build/v0.1` (frozen), `audit/`.                                                     |
| `adapters/gptcache`, `adapters/litellm` | Python sidecars (venvs gitignored; exact versions in `requirements.lock`). LiteLLM needs Qdrant v1.20.0 on port 6333, which the maintainer runs in Docker.                             |
| `external/omniroute`                    | OmniRoute 3.8.54 installed outside the workspace (gitignored, about 2.6 GB; install scripts not run).                                                                                  |
| `results/`                              | Current result files (`*.json`), `report.md`, `charts/`, `archive/` (superseded runs), `verification/`.                                                                                |

Tooling: pnpm via `corepack pnpm` (pnpm isn't on PATH), TypeScript 6 strict, ESLint, Prettier,
Vitest, Node ≥ 22. Checks: `corepack pnpm lint`, `corepack pnpm test` (also typechecks),
`corepack pnpm dataset:build` + `corepack pnpm dataset:validate`. CI runs all of these on Node 22
and 24, plus a 40-pair benchmark smoke test on Node 24. Long benchmark runs: start them detached
(`nohup … &`) with a log under `.cache/`, because background jobs die when a session ends.

## Dataset v0.1 (frozen)

- 630 pairs: dev 301 (126 reuse, 175 reject), test 329 (135 reuse, 194 reject). Categories:
  paraphrase, number, unit, negation, entity, direction, comparative, temporal, quantifier,
  target_format, context, params. Templated 572, freeform 58, human-written 0.
- `manifest.json` sha256 `5f99c6b7de6b853268f8e8faf54dfe2bffbc41a90524e9a7110c7a4c47245461`.
  Rebuild is byte-identical, and CI fails on any diff.
- Blind audits by the maintainer: round 1 84.7% (n=300), round 2 83.0% (n=100), about 88% without
  `params`. Reject-pair agreement is lower (74–75%) in both rounds. One auditor, the author; an
  independent auditor is planned for v0.2.
- Label definitions to respect in the checker (DATASHEET "params pairs"):
  - a model change is `reject`;
  - an output-changing system prompt is `reject`, except _one-sentence cached → default new_, which
    is `reuse`;
  - tools are `reject` (only relevant tools are used);
  - a change of form only (trailing newline, explicit default `top_p: 1`) is `reuse`;
  - temperature-only changes aren't in v0.1 (left to the policy gate).
- Direction-dependent alternatives (`>` slot marker) exist once: `code-list-dedupe`.
- Provenance: everything is AI-written; only d01–d10 were author-reviewed (DATASHEET "Who reviewed
  the drafts").
- Any change to the data is a new version. Don't edit `datasets/build/v0.1`.

## Key decisions (pointers into docs/DECISIONS.md)

- Protocol: isolated mode with a mock upstream and response IDs; warmup 20 pairs and 3 timed
  repeats; latency is the median of per-repeat percentiles, split into hits and misses
  (2026-11-25, M2 and post-M2).
- Compare systems at operating points (false hit rate at a fixed true hit rate), not at equal
  thresholds (2026-11-25, post-M2).
- GPTCache 0.1.44 from PyPI (2024-08-01): threshold mapping is cosine ≥ 2t−1, verified by hand
  (2026-11-25, M3 decisions).
- OmniRoute 3.8.54: two configs, default (vector cache off) and vector cache on. It embeds
  role-prefixed text including the system prompt. Its default provider rate limit (350 ms,
  60 requests per minute) is kept, so read its hit latency, not its miss latency (2026-11-25 and
  2026-11-26).
- LiteLLM 1.110.3: needs `fastapi`, `orjson` and `soundfile` beyond a plain install for any SDK
  cache hit (upstream BerriAI/litellm#42195, fixed only in 1.112.0-rc.1). Uses the bench MiniLM
  embeddings endpoint, not its default paid model. Tested non-streaming only (2026-11-25 and
  2026-11-26).
- Splits: by seed; freeform about 25/75; separate streams per freeform source; deleted drafts kept
  as placeholders; near-duplicate inheritance at pair similarity ≥ 0.90 (2026-11-26).
- M4 constraint: `remicache` stays lightweight. No ML runtime or native modules; the verifier is an
  optional peer dependency or a separate package. Only `remicache-bench` depends on Transformers.js
  (2026-11-25, post-M2).

## Current results (dev split, dataset v0.1)

All numbers come from `results/report.md` (26 runs, regenerated 2026-11-28 on frozen v0.1 dev, 301
pairs; every run has `git_dirty: false`, 0 errors). Superseded M3 runs on the pre-freeze dev split
are in `results/archive/m3-pre-v0.1-freeze/`.

False hit rate at a fixed true hit rate (interpolated over each threshold sweep; no CIs):

| system                                       | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | wording-only FH @ TH 85% |
| -------------------------------------------- | ----------: | ----------: | ----------: | -----------------------: |
| reference (MiniLM, last user message)        |       59.6% |       64.4% |       74.9% |                    58.4% |
| GPTCache 0.1.44                              |       71.2% |       75.1% |       79.1% |                    71.1% |
| LiteLLM 1.110.3                              |       58.6% |       63.8% |       73.9% |                    64.7% |
| OmniRoute 3.8.54, vector cache on            |       59.1% |       65.0% |       74.4% |                    66.5% |
| OmniRoute 3.8.54, default (vector cache off) | not reached |           – |           – |                        – |

- The picture is the same as before the freeze: operating points moved by at most ±3 points.
- **Every semantic cache serves the wrong answer to most `reject` pairs at useful true hit rates.**
  This is the gap M4 targets.
- OmniRoute default: true hit 2.4%, false hit 0.0%. Only its exact-match cache is active; the 3 hits
  are form-only `params` pairs.
- Context and params pairs (n=11 reuse, 18 reject): the reference and GPTCache key on the last
  message only, so their false hit rate there is 100% by design. LiteLLM and OmniRoute scope by
  full conversation and params, so they are lower (LiteLLM 39%, OmniRoute 28% at t0.70).
- Freeform pairs (dev n=6 reuse, 11 reject) behave unlike templated ones: true hits drop fast as
  the threshold rises (the reference reaches 0% at t0.85). The sample is small, but it is the main
  overfitting signal for M4.
- Hit latency p50: reference about 1.6 ms (in-process), OmniRoute about 21 ms, LiteLLM about 25 ms,
  GPTCache about 190 ms (Python sidecar with ONNX embedding). OmniRoute's miss latency reflects its
  default rate limiter (p99 up to 39 s), not cache overhead.

## Plan for M4: checker v0.1 (policy, context, structural guards)

Goal (SPEC §6 and §8): `createChecker(options).check(incoming, cached, similarity?)` returns
`{ verdict, stage, reasons[], similarity?, latencyMs }`. Done when reference + checker results on
`dev` exist, with an ablation table and latency numbers. The verifier is M5, not M4.

1. **API and package shape** in `packages/remicache`: types (`RequestShape`, `Decision`,
   `CheckerOptions` with presets `strict | balanced | lenient` and per-guard toggles), with no
   runtime dependencies. Fail closed: any error or latency-budget overrun means `reject`. Every
   rejection carries reason codes.
2. **Policy gate:** temperature > 0 (unless allowed), tool-call responses (unless allowed),
   never-cache routes.
3. **Context guard:** model, system prompt, tools, sampling params and earlier turns must match by
   normalized hash. Only the final user message may differ. Normalization must keep the dataset's
   form-only `reuse` cases passing (trailing newline in the system prompt, explicit default
   `top_p: 1`). The one-sentence direction exception needs a decision: the context guard as
   specified rejects any system-prompt difference. Ask the maintainer before special-casing it.
4. **Structural guards** on the final user messages: numbers (digits, words, separators, Indian
   lakh/crore, %, ranges, k suffix), units and currencies, negation (contractions, implicit
   negators), entities (names, places, products, versions, languages), direction ("X to Y"),
   comparatives and superlatives, temporal expressions, quantifiers, and target or format. Avoid
   false rejections: "5" vs "five", "Bombay" vs "Mumbai", and reordering that keeps the meaning.
5. **Tests:** a unit test per guard with tricky positive and negative examples written
   independently of the dataset, plus property-based tests for number and unit parsing.
6. **Bench integration:** wrap the reference cache with the checker (a new system, e.g.
   `reference+checker`), run the dev sweep, and add an **ablation table** (each guard off in turn)
   and latency (guards only: target low single-digit ms p99).
7. **Overfitting guard:** develop on `dev` only. Watch templated vs freeform results (the report
   has a section for this). The freeform pairs and the 14 one-side near-duplicate warnings are the
   best signal of whether guards generalize beyond the seed phrasing.

Open questions for the maintainer before or during M4: the one-sentence exception in the context
guard (step 3); whether the checker sees only the final user message for wording guards (SPEC says
yes); how to name and package the bench system that wraps the checker.

## Known issues and limitations

- One auditor (the author); many labels are AI-written and AI-reviewed (DATASHEET).
- Per-category counts are small: no per-category claims.
- OmniRoute's miss latency is dominated by its default rate limiter.
- LiteLLM was tested non-streaming only.
- 14 one-side near-duplicate warnings remain, all reviewed and kept.
