# RemiCache

**Know when it's safe to reuse an LLM answer.**

RemiCache is **not a cache**. It is a small, local safety checker that sits _inside_ any
semantic cache and decides whether reusing a cached answer for a new request is actually safe.
Semantic caches match prompts by embedding similarity, so "Convert 5 USD to INR" and
"Convert 50 USD to INR" can be served the same answer. RemiCache is designed to detect
cases like this; how well it does is measured by RemiCache Bench.

This repo has two parts:

- **RemiCache** (`packages/remicache`, npm: `remicache`): the safety checker library.
- **RemiCache Bench** (`packages/remicache-bench`, npm: `remicache-bench`): a reproducible
  benchmark that measures false hits and true hits of semantic caches.

> Status: early development (milestone M2). Dataset v0.1 is still a draft (audit pending), so there
> are no headline results yet. Every number this README will ever show comes from a saved,
> reproducible run in `results/`.

## Development

Requires Node 22+ and pnpm (via `corepack`).

```sh
corepack enable   # or prefix commands with `corepack pnpm`
pnpm install
pnpm lint && pnpm typecheck && pnpm test
```

## Dataset

`datasets/` holds the benchmark pairs: a cached request A, a new request B, and a label saying
whether reusing A's answer for B is correct. See [datasets/DATASHEET.md](datasets/DATASHEET.md).

```sh
pnpm dataset:build      # rebuild datasets/build/v0.1 from the seeds (byte-identical every time)
pnpm dataset:validate   # schema, duplicates, split leakage, manifest hashes, counts
pnpm dataset:audit      # blind manual audit; --report computes agreement
```

## Benchmark

```sh
pnpm bench run --split dev --thresholds 0.80,0.85,0.90   # reference cache vs the mock upstream
pnpm bench report                                       # results/report.md + charts
```

The first run downloads the embedding model (about 90 MB) to `.cache/models`. See
[docs/METHODOLOGY.md](docs/METHODOLOGY.md) for the protocol and metrics.

## License

- Code: [MIT](LICENSE).
- Dataset files (`datasets/build/`, seeds and generated pairs): [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).
  Third-party sources keep their own licenses; see [datasets/LICENSES.md](datasets/LICENSES.md).
