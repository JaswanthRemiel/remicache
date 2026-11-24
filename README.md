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

> Status: early development (milestone M0, scaffold). No results yet. Every number this README
> will ever show comes from a saved, reproducible run.

## Development

Requires Node 22+ and pnpm (via `corepack`).

```sh
corepack enable   # or prefix commands with `corepack pnpm`
pnpm install
pnpm lint && pnpm typecheck && pnpm test
```

## License

- Code: [MIT](LICENSE).
- Dataset files (`datasets/build/`, seeds and generated pairs): [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).
  Third-party sources keep their own licenses; see [datasets/LICENSES.md](datasets/LICENSES.md).
