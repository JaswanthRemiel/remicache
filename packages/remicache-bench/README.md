# remicache-bench

RemiCache Bench: a reproducible benchmark of **false hits** (a cached answer served for a request
that needed a different one) and **true hits** in semantic caches for LLM apps.

```sh
npm install -g remicache-bench   # or: npx remicache-bench --help
remicache-bench run --split dev --systems reference,reference+remicache --limit 40
remicache-bench report --split dev
```

- **Dataset:** the frozen RemiCache dataset v0.1 (dev and test, 630 adversarial pairs) and the
  crowded-cache hard distractors are bundled under `data/` (CC-BY-4.0). Inside a clone of the
  repo, `datasets/` is used instead.
- **Systems:** `reference` (a naive embedding cache) and `reference+remicache` run from the
  package alone; the embedding model downloads on first use. GPTCache, LiteLLM and OmniRoute need
  their separately installed sidecars from a clone of the repo (see its README).
- **Test split:** needs `--final`. v0.1's final runs are done; please don't tune on test.
- Results are written as JSON to `results/`, one file per configuration, with the commit,
  environment and every pair's outcome; `report` rebuilds the Markdown report and charts from
  them.

Method, results and limitations: the [project README](https://github.com/JaswanthRemiel/remicache#readme) and
[docs/METHODOLOGY.md](https://github.com/JaswanthRemiel/remicache/blob/main/docs/METHODOLOGY.md).

Node 22+. Code MIT (`LICENSE`); bundled dataset CC BY 4.0, with attribution in `DATA-LICENSE.md`.
