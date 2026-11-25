"""OpenAI-compatible sidecar around LiteLLM's documented semantic cache (qdrant-semantic).

    POST /v1/chat/completions   litellm.completion(..., caching=True) to the mock upstream
    POST /admin/reset           {"similarity_threshold": 0.8} -> empty cache at that threshold
    GET  /health

Embeddings come from the bench's local OpenAI-compatible endpoint (not LiteLLM's default model).
"""
import argparse
import json
import os
import sys
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, required=True)
ap.add_argument("--upstream", required=True, help="chat base URL, e.g. http://127.0.0.1:8787/v1")
ap.add_argument("--embeddings", required=True, help="embeddings base URL, e.g. http://127.0.0.1:9000/v1")
ap.add_argument("--qdrant", default="http://127.0.0.1:6333")
args = ap.parse_args()

# The semantic cache calls litellm.embedding("openai/...") without an api_base, so the OpenAI
# provider's base URL comes from the environment. Chat calls pass api_base explicitly.
os.environ["OPENAI_API_BASE"] = args.embeddings
os.environ["OPENAI_BASE_URL"] = args.embeddings
os.environ.setdefault("OPENAI_API_KEY", "benchmark-dummy-key")

import litellm  # noqa: E402
from litellm.caching.caching import Cache  # noqa: E402

EMBEDDING_MODEL = "openai/all-MiniLM-L6-v2"
state = {"threshold": None, "collection": None}


def qdrant(method: str, path: str, body=None):
    req = urllib.request.Request(
        args.qdrant + path,
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={"content-type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"{}")


def reset(threshold: float) -> None:
    if state["threshold"] != threshold:
        collection = f"remicache_bench_t{round(threshold * 100):03d}"
        litellm.cache = Cache(
            type="qdrant-semantic",
            qdrant_api_base=args.qdrant,
            qdrant_collection_name=collection,
            qdrant_semantic_cache_embedding_model=EMBEDDING_MODEL,
            qdrant_semantic_cache_vector_size=384,
            similarity_threshold=threshold,
        )
        state.update(threshold=threshold, collection=collection)
    # Empty the collection (LiteLLM's /cache/flushall doesn't support semantic caches).
    qdrant("POST", f"/collections/{state['collection']}/points/delete?wait=true", {"filter": {}})
    count = qdrant("POST", f"/collections/{state['collection']}/points/count", {"exact": True})["result"]["count"]
    if count != 0:
        raise RuntimeError(f"qdrant collection not empty after reset: {count}")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"ok": True, "litellm": litellm.version if hasattr(litellm, "version") else "1.110.3"})
        else:
            self._json(404, {"error": {"message": "not found"}})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("content-length") or 0)) or b"{}")
        try:
            if self.path == "/admin/reset":
                reset(float(body.get("similarity_threshold", 0.8)))
                return self._json(200, {"ok": True})
            if self.path != "/v1/chat/completions":
                return self._json(404, {"error": {"message": "not found"}})
            if state["threshold"] is None:
                return self._json(409, {"error": {"message": "call /admin/reset first"}})
            body["model"] = "openai/" + str(body.get("model", "model-a"))
            res = litellm.completion(api_base=args.upstream, api_key="benchmark-dummy-key", caching=True, **body)
            if not body.get("stream"):
                return self._json(200, res.model_dump())
            self.send_response(200)
            self.send_header("content-type", "text/event-stream")
            self.end_headers()
            for chunk in res:
                self.wfile.write(f"data: {chunk.model_dump_json()}\n\n".encode())
            self.wfile.write(b"data: [DONE]\n\n")
        except Exception as e:
            return self._json(500, {"error": {"message": f"{type(e).__name__}: {e}"}})


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", args.port), Handler)
    print(f"litellm sidecar listening on {args.port}", flush=True)
    sys.exit(server.serve_forever())
