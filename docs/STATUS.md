# Project status and handoff

Last updated: 2026-12-06 (M7 in progress). A fresh session should be able to continue from this file alone, using
the pointers below for detail.

## Where things stand

- **Done:** M0 (scaffold), M1 (dataset), M2 (runner, reference cache, report), M3 (external
  baselines, rerun on the frozen dataset), M4 (checker v0.1, approved), M5 (verifier package, model choice, presets, **final test run 2026-11-30, all 54 runs clean;
  report `results/report-test.md`, summary in DECISIONS.md**), awaiting the maintainer's review. Dataset **v0.1
  is frozen** (git tag `dataset-v0.1`).
- **Done, awaiting review:** M6 (crowded-cache mode). Final test run 2026-12-05/06, exactly as pre-registered in f30f124: 19 runs, 0 errors, 0 repeat disagreements. One abort (Mac reboot during GPTCache, no partial output); GPTCache, OmniRoute and LiteLLM were then run from the same code. Write-up in `results/report-crowded-test.md`, log in DECISIONS.md. Headline: `balanced` nearest-only gets 64.4% true / 0.0% false / 2.1% wrong-entry hits at t0 (2 genuinely wrong answers to reuse requests) and 63.7 / 0.0 / 1.8% at t0.80 (none genuinely wrong). Accepted 2026-12-06; the maintainer reviewed the 7 hand-judged hits and agreed with all of them.
- **In progress:** M7 (release). Done so far: package rename to `remicache-verifier` (unscoped), README, charts with the verifier series, pre-release checklist (`docs/RELEASE-CHECKLIST.md`). Packaging done: 0.1.0 tarballs, clean installs and dry-run publish clean (DECISIONS.md). Blog and outreach drafts approved (outreach not filed). Release prep done: light-mode chart fix, `DATA-LICENSE.md` in the bench package, `CHANGELOG.md`, release notes, trusted-publishing workflow (`.github/workflows/release.yml`, not run) and `docs/RELEASING.md`. v0.1.0 published by the maintainer (all three packages on npm, tag `v0.1.0`). v0.1.1 prepared (version bump, CHANGELOG; no package changes) for the maintainer to tag and push. Nothing is published, filed or made public by Claude.
- **Website:** `web-app/` (Next.js + Fumadocs on Cloudflare Workers via OpenNext, for remicache.remiel.in). Built and checked locally, not deployed. The maintainer connects it in Cloudflare (see `web-app/README.md`).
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

| path                                    | contents                                                                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/remicache`                    | The checker: `src/checker.ts` (pipeline), `policy.ts`, `context.ts`, `guards/` (9 structural guards), `text/` (tokenizer, number parser, lexicons, lazy word list). `data/words.txt` is ESDB/SCOWL size 50. No runtime dependencies. |
| `packages/remicache-verifier`           | `remicache-verifier`: optional cross-encoder `Verifier` (Transformers.js). `src/models.ts` pins the candidates, per-arch ONNX files and per-preset thresholds; the default is `nli-deberta-xsmall`.                                  |
| `packages/remicache-bench`              | npm `remicache-bench`: dataset schema and validator, runner, metrics, report, mock upstream, reference cache, embedder and embeddings endpoint, system adapters (`src/systems/`), CLI.                                               |
| `datasets/`                             | Private workspace package: generators, seeds, freeform pairs, build, validator, blind-audit tool, `build/v0.1` (frozen), `audit/`.                                                                                                   |
| `adapters/gptcache`, `adapters/litellm` | Python sidecars (venvs gitignored; exact versions in `requirements.lock`). LiteLLM needs Qdrant v1.20.0 on port 6333, which the maintainer runs in Docker.                                                                           |
| `external/omniroute`                    | OmniRoute 3.8.54 installed outside the workspace (gitignored, about 2.6 GB; install scripts not run).                                                                                                                                |
| `results/`                              | Current result files (`*.json`), `report.md`, `charts/`, `archive/` (superseded runs), `verification/`.                                                                                                                              |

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
- M4 checker (2026-11-28 and 2026-11-29): no exceptions in the context guard (any system prompt
  difference is rejected; earlier turns must match after whitespace and case normalization);
  missing temperature rejected by default (`allowMissingTemperature`; **the README must say so
  prominently**); API `check({ incoming, cached, similarity?, meta? })`; presets and similarity
  bands moved to M5; word list ESDB size 50 (chosen over 35); typo tolerance on by default; only the
  nearest candidate is checked (M6: consider next-nearest). The dev loop and every rule it added are
  logged there.
- M5 (2026-11-29): verifier in a separate package; it runs after the guards and can only turn a
  reuse into a reject; model `cross-encoder/nli-deberta-v3-xsmall`, **one direction** (round 2:
  the only configuration meeting p99 ≤ 25 ms on the x86 CI runner and the AUC bar), int8 files per
  CPU (ARM; x86 AVX-512 VNNI when the CPU reports it, else AVX2); `balanced` = all mode (verifier on every guard-passed pair),
  `strict` = all mode with a higher threshold, `lenient` = gray mode with high band 0.95; presets
  never relax the policy gate, context guard or guards (test). Verifier p99 budget 25 ms per call on
  both platforms, checker budget 100 ms with a verifier. README text never quotes dev numbers as
  headline results.
- M4 constraint: `remicache` stays lightweight. No ML runtime or native modules; the verifier is an
  optional peer dependency or a separate package. Only `remicache-bench` depends on Transformers.js
  (2026-11-25, post-M2).

## Current results (dev split, dataset v0.1)

All numbers come from `results/report.md` (187 runs on frozen v0.1 dev, 301 pairs: 26 M3, 91 M4 and
70 M5 round-2 runs; every run has `git_dirty: false`, 0 errors). Verifier model comparison:
`results/verification/m5-verifier-report.md`. Superseded M3 runs on the pre-freeze dev
split are in `results/archive/m3-pre-v0.1-freeze/`.

False hit rate at a fixed true hit rate (interpolated over each threshold sweep; no CIs):

| system                                       | FH @ TH 80% | FH @ TH 85% | FH @ TH 90% | wording-only FH @ TH 85% |
| -------------------------------------------- | ----------: | ----------: | ----------: | -----------------------: |
| reference (MiniLM, last user message)        |       59.6% |       64.4% |       74.9% |                    58.4% |
| GPTCache 0.1.44                              |       71.2% |       75.1% |       79.1% |                    71.1% |
| LiteLLM 1.110.3                              |       58.6% |       63.8% |       73.9% |                    64.7% |
| OmniRoute 3.8.54, vector cache on            |       59.1% |       65.0% |       74.4% |                    66.5% |
| OmniRoute 3.8.54, default (vector cache off) | not reached |           – |           – |                        – |
| **reference+remicache (checker v0.1)**       |        2.3% |        4.6% | not reached |                     4.1% |
| **reference+remicache+verifier (balanced)**  |        0.0% | not reached | not reached |              not reached |

- **M5:** with the verifier (balanced, all mode), the checker alone gets 82.5% true hits and 0.0%
  false hits on dev (guards alone: 88.1%, 5.1%); the verifier runs on 40% of pairs; checker p99
  10.6–12.0 ms per decision on the Mac (Apple M5), one direction. Lenient (gray, high 0.95):
  86.5% / 0.6%, the verifier on 13% of pairs. Strict: 78.6% / 0.0%. Freeform (n = 6 / 11):
  balanced 2/6 true hits, 0/11 false hits. Verifier per call on x86 (Intel Xeon 6975P-C, 2 cores,
  VNNI file): p50 13.1 ms, p99 17.2 ms. Round-1 (both directions) runs are in
  `results/archive/m5-round1-both-directions/`.

- **M4:** the checker cuts the reference's false hit rate from 59.6% to 2.3% at 80% true hits. It
  doesn't reach 90% true hits: on its own (threshold 0) it gets 88.1% true hits and 5.1% false
  hits. Checker latency p99 is 0.55–0.86 ms per decision (target: low single-digit ms).
- **Ablation** (checker alone, change in false hit rate when a part is off): numbers +24.0 points,
  entities +11.4, context +10.3, negation +8.6, target/format +7.4, direction +6.9, quantifiers
  +6.9, comparatives +4.6 (and true hits +4.8), temporal +4.6, units +4.6. **Policy gate and typo
  tolerance: no change on dev** (every request sets `temperature: 0`; the pairs have almost no
  typos).
- **Overfitting signal:** checker alone, templated 90% true / 4% false hits vs freeform 50% (3/6)
  / 18% (2/11). Small samples, but the guards fit the templated phrasing better.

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

## Final evaluation (done 2026-11-30; accepted as-is)

Full write-up: `results/report-test.md` (hand-written sections above the generated report). The
results are accepted as they are: nothing in the checker, the thresholds or the dataset changes for
v0.1.

1. **Pre-registered headline:** `balanced` did not reach 80%, 85% or 90% true hits on test ("not
   reached", overall and wording-only). Best: **66.7% true hits (90/135) at 0.0% false hits
   (0/194)**, at threshold 0. Templated 69% / 0%, freeform 53% / 0%.
2. **Upper bounds for the 0% results** (one-sided 95%, exact Clopper-Pearson for 0 successes,
   1 − 0.05^(1/n)): 1.5% for n=194 (overall), 1.7% for n=170 (wording-only, templated), 11.7% for
   n=24 (freeform, context+params).
3. **Exploratory (not pre-registered):** at roughly equal true hits (67–72%, threshold 0.95),
   LiteLLM serves 46.4% false hits, OmniRoute 50.0%, GPTCache 64.4% and reference 50.0% (at 60.0%
   true hits).
4. **Dev → test gap:** `balanced` true hits fell from 82.5% to 66.7%, and guards only from 88.1% to
   71.9%. The loss is in templated pairs (85% → 69%) and comes from the guards (temporal,
   paraphrase, target format, unit, negation); the verifier cost 7 true hits on both splits.
   Freeform didn't drop (n is tiny). Every lost true hit was a rejection (a cache miss), never a
   wrong answer: `balanced` false hits stayed at 0.
5. **Limitations:** adversarial pairs, not real traffic; one auditor; AI-written freeform pairs; a
   tiny freeform sample (17 reuse / 24 reject on test).
6. **v0.2 goals:** improve true hits on paraphrases without increasing false hits; a fresh test
   split; an independent second auditor; human-written pairs; **real-traffic replay with judged
   hits** (crowded-cache mode still uses adversarial pairs, and M6 reports no dollar estimate).

All 54 runs were clean (0 errors, 0 repeat disagreements, no aborted runs). Run log in DECISIONS.md
(2026-11-30).

## Known issues and limitations

- One auditor (the author); many labels are AI-written and AI-reviewed (DATASHEET).
- Per-category counts are small: no per-category claims.
- OmniRoute's miss latency is dominated by its default rate limiter.
- LiteLLM was tested non-streaming only.
- 14 one-side near-duplicate warnings remain, all reviewed and kept.
- Checker v0.1 limitations (METHODOLOGY "Known limitations"): system prompt differences and
  histories with typos or extra turns are rejected by design; abbreviations ("LTCG"), missing
  aliases and guarded-word synonyms are rejected; swapped everyday nouns aren't caught; no unit
  conversion; typo tolerance may merge two unfamiliar names one edit apart.
- The README (M7) must say that requests without a temperature are never reused by default, and
  must not quote dev numbers as headline results.
- Verifier limitations (METHODOLOGY): tuned on 301 dev pairs (few freeform); costs true hits; gray
  mode can't catch swaps above the high band; ARM and x86 files can decide differently near the
  threshold. The threshold chart doesn't draw the verifier family yet (five colors; M7).
