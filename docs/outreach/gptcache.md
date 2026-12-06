# Draft: note to the GPTCache maintainers

**Title:** Benchmark results for GPTCache's README semantic-cache setup (false hits on near-duplicate prompts)

Hi GPTCache team,

We built an open benchmark of when it's safe to reuse a cached LLM answer, and GPTCache 0.1.44 (the
current PyPI release) is one of the systems we tested. We're sharing the results in case they're
useful. This isn't a bug report, and we'd welcome corrections to how we set it up.

**Setup:** the README's "OpenAI API + GPTCache, similar search cache" example: `Onnx()` embedding
(`GPTCache/paraphrase-albert-onnx`), sqlite + faiss, `SearchDistanceEvaluation()`, the openai adapter
and the default `pre_embedding_func` (last message only). Thresholds 0.70–0.99. A local mock served as
the upstream.

**What we saw** (test split, 329 deliberately hard pairs):

- At threshold 0.95, 67.4% of the pairs that were fine to reuse were reused, and 64.4% (125/194) of the
  pairs that needed a different answer were also served from cache. Interpolated to 80% true hits, the
  false hit rate was 77.3%.
- **Context and parameter changes are invisible to the default key.** It embeds only the last
  message, so pairs that differ only in system prompt, earlier turns, model or sampling parameters
  were all served from cache (24/24 at every threshold).
- **Threshold scale:** with `SearchDistanceEvaluation`, a hit means cosine ≥ 2t − 1, so
  `similarity_threshold=0.8` means cosine ≥ 0.60. A short note in the docs might help users who expect
  0.8 to mean cosine 0.8.
- In a crowded cache (2,000 preloaded entries), 24.6–40.1% of all requests were answered from a
  different entry than the right one, depending on threshold.

These pairs are adversarial by design, so none of this is a production error rate. Including the
system prompt and parameters in the cache key (or documenting that they're excluded) would remove a
whole class of these cases.

Method, data and every result file: https://github.com/JaswanthRemiel/remicache. Happy to rerun with a configuration you'd recommend.
