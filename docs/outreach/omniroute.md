# Draft: note to the OmniRoute maintainers

**Title:** Benchmark results for OmniRoute's response caches, and an observation about exact copies in a crowded cache

Hi OmniRoute team,

We built an open benchmark of when it's safe to reuse a cached LLM answer, and tested OmniRoute 3.8.54.
We're sharing the results in case they're useful.

**Setup:** default config (vector cache off, exact-match cache on), and the vector cache turned on at
thresholds 0.70–0.95 with a local MiniLM embedding endpoint (not an OmniRoute default). A local mock
served as the upstream.

**What we saw** (test split, 329 deliberately hard pairs):

- **Default config: 0 false hits (0/194).** The exact-match cache serves only identical requests,
  treating a missing `top_p` as 1, so it never served a wrong answer in our runs. The vector cache
  being off by default, and restricted to `temperature: 0` requests when on, are safe defaults.
- **Vector cache on:** at 0.95, 71.9% of the pairs that were fine to reuse were reused, and 50.0%
  (97/194) of the pairs that needed a different answer were also served from cache. Interpolated to 80%
  true hits, the false hit rate was 60.0%. Embedding role-prefixed lines including the system prompt
  raises similarity for every pair that shares a system prompt.
- **An observation in a crowded cache (2,000 preloaded entries), inferred, not traced per
  request:** with the vector cache on, true hits fell to 18.5–23.0%, from 36.3% with it off. From the
  source, `lookup()` tries the exact hash first, and a request answered from the vector cache isn't
  stored. So when a preloaded request is answered by an earlier similar entry, its exact copy never
  enters the cache, and an identical request later gets the vector cache's nearest entry instead.
  Storing an exact-hash entry on semantic hits might be worth considering. We may have misread the
  code, though.
- **For benchmarkers:** the provider rate limiter (auto-enabled for API-key providers) dominates
  sequential miss latency (waits of about 39 s at each 60-request boundary). It doesn't affect hit
  decisions. We turned it off only in crowded-cache mode.

These pairs are adversarial by design, so none of this is a production error rate.

Method, data and every result file: https://github.com/JaswanthRemiel/remicache. Corrections are very welcome.
