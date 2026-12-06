# Changelog

All notable changes to `remicache`, `remicache-verifier` and `remicache-bench`. The three packages
share one version number. Each `## [x.y.z]` section is used as the GitHub release notes for tag
`vx.y.z`.

## [0.1.1] - 2026-12-06

Patch release. No changes to the packages' code, bundled dataset or package READMEs since 0.1.0;
only the version number changes.

### Docs

- The repo's release checklist and status file now record that 0.1.0 is published on npm.

### Release workflow

- Publish local tarballs as `./pack/<file>.tgz`. Without the `./`, npm read `pack/<file>.tgz` as
  a GitHub repository and the first v0.1.1 run failed before publishing anything.

## [0.1.0] - 2026-12-06

First release.

### remicache

- Checker for semantic caches: `createChecker()` and `check({ incoming, cached, similarity? })`
  return `reuse` or `reject`, with machine-readable reasons.
- Policy gate: requests without a temperature, or with a non-zero one, are never reused by default
  (`policy.allowMissingTemperature`, `policy.allowNonZeroTemperature`). Also covers cached tool calls
  and never-cache routes.
- Context guard: model, system prompt, tools, parameters and earlier turns must match.
- Structural guards on the final message: numbers, units, negation, quantifiers, comparatives,
  direction, time references, output format and entities, with typo tolerance.
- Presets `strict`, `balanced` and `lenient`, which set how a verifier is used and never relax the
  guards. Latency budget with fail-closed rejection. No dependencies.

### remicache-verifier

- Optional cross-encoder verifier (`cross-encoder/nli-deberta-v3-xsmall`, pinned, int8 ONNX, 87.4 MB,
  CPU via Transformers.js). It can only turn a `reuse` into a `reject`. Uses the AVX-512 VNNI file on
  x86 CPUs that support it.

### remicache-bench

- RemiCache Bench: isolated mode and crowded-cache mode, threshold sweeps, bootstrap intervals,
  Markdown reports and SVG charts, adapters for GPTCache, LiteLLM and OmniRoute.
- Bundles the frozen RemiCache dataset v0.1 (630 adversarial pairs, CC BY 4.0).

### Results

- On the pre-registered v0.1 test split, `balanced` did **not** reach the 80% true-hit target. Its best
  was 66.7% true hits (90/135) at 0 false hits out of 194 (95% upper bound 1.5%). In crowded-cache
  mode at threshold 0, it gave 2 genuinely wrong answers to `reuse` requests. See the README and
  `results/`.
