# LiteLLM adapter

OpenAI-compatible sidecar around LiteLLM 1.110.3's `qdrant-semantic` cache, used by RemiCache Bench.

**Not LiteLLM's default embedding model.** LiteLLM's documented default for the semantic cache is
`text-embedding-ada-002` (a paid OpenAI API). The benchmark points LiteLLM at the bench's local
OpenAI-compatible `/v1/embeddings` endpoint, which serves the same pinned
`Xenova/all-MiniLM-L6-v2` as the reference cache.

## Setup (maintainer)

```sh
# Python 3.12 (LiteLLM needs >= 3.10)
uv venv adapters/litellm/.venv --python 3.12
uv pip install --python adapters/litellm/.venv/bin/python -r adapters/litellm/requirements.txt
adapters/litellm/.venv/bin/pip freeze > adapters/litellm/requirements.lock   # or: uv pip freeze --python ...

# Qdrant v1.20.0 on port 6333
docker run --rm -p 6333:6333 qdrant/qdrant:v1.20.0
```

Then: `pnpm bench run --split dev --systems litellm`.
