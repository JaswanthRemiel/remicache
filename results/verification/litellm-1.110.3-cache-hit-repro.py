# Repro: plain `pip install litellm==1.110.3` (fresh venv, Python 3.12), qdrant-semantic cache, one hit.
# Needs Qdrant on 127.0.0.1:6333. A local stub serves chat + embeddings. Call 1 = miss (ok), call 2 = hit.
# Swap the Cache(...) line for Cache(type="local") to see the same failure without Qdrant.

import os, traceback, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_POST(self):
        b=json.loads(self.rfile.read(int(self.headers['content-length'])))
        if self.path.endswith('/embeddings'):
            out={"object":"list","data":[{"object":"embedding","index":0,"embedding":[0.05]*384}],"model":"x","usage":{"prompt_tokens":1,"total_tokens":1}}
        else:
            out={"id":"x","object":"chat.completion","created":1,"model":"m","choices":[{"index":0,"message":{"role":"assistant","content":"hi"},"finish_reason":"stop"}],"usage":{"prompt_tokens":1,"completion_tokens":1,"total_tokens":2}}
        d=json.dumps(out).encode(); self.send_response(200); self.send_header('content-type','application/json'); self.send_header('content-length',str(len(d))); self.end_headers(); self.wfile.write(d)
srv=HTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{srv.server_port}/v1"
os.environ["OPENAI_API_BASE"]=base; os.environ["OPENAI_API_KEY"]="k"
import litellm
from litellm.caching.caching import Cache
litellm.cache=Cache(type="qdrant-semantic",qdrant_api_base="http://127.0.0.1:6333",qdrant_collection_name="remicache_tb_probe",qdrant_semantic_cache_embedding_model="openai/all-MiniLM-L6-v2",qdrant_semantic_cache_vector_size=384,similarity_threshold=0.8)
for i in range(2):
    try:
        r=litellm.completion(model="openai/model-a",api_base=base,api_key="k",caching=True,messages=[{"role":"user","content":"hello"}],temperature=0)
        print("ok", r.choices[0].message.content, getattr(r,"_hidden_params",{}).get("cache_hit"))
    except Exception:
        traceback.print_exc()
import time; time.sleep(1)
