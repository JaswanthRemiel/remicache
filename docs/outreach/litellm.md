# Draft: note to the LiteLLM maintainers

**Title:** Benchmark results for the `qdrant-semantic` cache, plus a note on the fastapi import (already fixed upstream)

Hi LiteLLM team,

We built an open benchmark of when it's safe to reuse a cached LLM answer, and tested LiteLLM 1.110.3's
`qdrant-semantic` cache (SDK, Qdrant v1.20.0). We're sharing what we found in case it's useful.

**Setup:** the SDK semantic cache, embeddings from a local MiniLM endpoint rather than the documented
default `text-embedding-ada-002` (a paid API), thresholds 0.70–0.95, and a local mock as the upstream.
We used only the MIT-licensed cache, nothing under `enterprise/`.

**What we saw** (test split, 329 deliberately hard pairs):

- At threshold 0.95, 67.4% of the pairs that were fine to reuse were reused, and 46.4% (90/194) of the
  pairs that needed a different answer were also served from cache. Interpolated to 80% true hits, the
  false hit rate was 58.1%, the lowest of the threshold-only caches we tested.
- **Scoping by model and parameters works.** Keying on all messages (system prompt included) and
  matching only the same model and request params kept false hits on context and parameter changes
  low: 12.5% at 0.95, against 100% for caches that embed only the last message.
- **Packaging note, already fixed upstream:** in 1.110.3 any SDK cache hit imports proxy-only modules
  and fails with `ModuleNotFoundError: fastapi` unless `fastapi`, `orjson` and `soundfile` are
  installed. BerriAI/litellm#52339 fixes it (1.112.0-rc.1 at the time of our runs). We installed
  those three packages rather than `litellm[proxy]`.
- In a crowded cache (2,000 preloaded entries), 23.7–31.3% of all requests were answered from a
  different entry than the right one, depending on threshold.

These pairs are adversarial by design, so none of this is a production error rate.

Method, data and every result file: https://github.com/JaswanthRemiel/remicache. Corrections to the setup are welcome.
