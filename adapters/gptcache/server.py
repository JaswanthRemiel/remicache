"""OpenAI-compatible sidecar around GPTCache 0.1.44's documented semantic cache.

Setup follows the GPTCache README example "OpenAI API + GPTCache, similar search cache"
(README.md:136-161 at tag 0.1.44): Onnx embedding, sqlite + faiss
data manager, SearchDistanceEvaluation, and the openai adapter (which embeds the last message's
content by default). Upstream is the benchmark's mock server.

    POST /v1/chat/completions   chat via gptcache.adapter.openai (stream or not)
    POST /admin/reset           {"similarity_threshold": 0.8} -> fresh, empty cache
    GET  /health
"""
import argparse
import json
import shutil
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer

import numpy as np
import openai as openai_sdk
from gptcache import Cache, Config
from gptcache.adapter import openai
from gptcache.embedding import Onnx
from gptcache.manager import manager_factory
from gptcache.similarity_evaluation.distance import SearchDistanceEvaluation

ONNX = Onnx()  # loaded once; reset only replaces the data manager and Cache object
state = {"cache": None, "dir": None}


def reset(threshold: float) -> None:
    old = state["dir"]
    data_dir = tempfile.mkdtemp(prefix="gptcache-bench-")
    dm = manager_factory("sqlite,faiss", data_dir=data_dir, vector_params={"dimension": ONNX.dimension})
    c = Cache()
    c.init(
        embedding_func=ONNX.to_embeddings,
        data_manager=dm,
        similarity_evaluation=SearchDistanceEvaluation(),
        config=Config(similarity_threshold=threshold),
    )
    # GPTCache skips the cache at random when temperature > 0 (numpy RNG); seed it so repeated
    # benchmark passes make the same decisions.
    np.random.seed(0)
    state.update(cache=c, dir=data_dir)
    if old:
        shutil.rmtree(old, ignore_errors=True)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # quiet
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
            self._json(200, {"ok": True, "gptcache": "0.1.44"})
        else:
            self._json(404, {"error": {"message": "not found"}})

    def do_POST(self):
        length = int(self.headers.get("content-length") or 0)
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError:
            return self._json(400, {"error": {"message": "invalid JSON"}})
        try:
            if self.path == "/admin/reset":
                reset(float(body.get("similarity_threshold", 0.8)))
                return self._json(200, {"ok": True})
            if self.path != "/v1/chat/completions":
                return self._json(404, {"error": {"message": "not found"}})
            if state["cache"] is None:
                return self._json(409, {"error": {"message": "call /admin/reset first"}})
            res = openai.ChatCompletion.create(cache_obj=state["cache"], **body)
            if not body.get("stream"):
                return self._json(200, json.loads(json.dumps(res, default=dict)))
            # Miss: generator of upstream chunks. Hit: list of 3 chunk dicts.
            self.send_response(200)
            self.send_header("content-type", "text/event-stream")
            self.end_headers()
            for chunk in res:
                self.wfile.write(f"data: {json.dumps(chunk, default=dict)}\n\n".encode())
            self.wfile.write(b"data: [DONE]\n\n")
        except Exception as e:  # report upstream/adapter errors to the runner
            return self._json(500, {"error": {"message": f"{type(e).__name__}: {e}"}})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, required=True)
    ap.add_argument("--upstream", required=True, help="OpenAI-compatible base URL, e.g. http://127.0.0.1:8787/v1")
    args = ap.parse_args()
    openai_sdk.api_base = args.upstream
    openai_sdk.api_key = "benchmark-dummy-key"
    # Single-threaded on purpose: GPTCache's core is not thread-safe.
    server = HTTPServer(("127.0.0.1", args.port), Handler)
    print(f"gptcache sidecar listening on {args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    sys.exit(main())
