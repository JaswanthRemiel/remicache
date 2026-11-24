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
