"""Check the GPTCache sidecar against plain GPTCache (no sidecar, no HTTP).

Runs dev pairs through GPTCache 0.1.44 set up exactly as the README example "OpenAI API +
GPTCache, similar search cache" (README.md:136-161 at tag 0.1.44), with a stub LLM, and compares hit decisions with a
benchmark result file. Also checks the threshold mapping: faiss returns squared L2 on
normalized vectors (2 - 2cos), score = 4 - d, hit iff score >= 4t, i.e. cos >= 2t - 1.

    python verify.py <dev.jsonl> <result.json> [n]
"""
import itertools
import json
import os
import sys
import tempfile

import numpy as np
from gptcache import Cache, Config
from gptcache.adapter import openai
from gptcache.embedding import Onnx
from gptcache.manager import CacheBase, VectorBase, get_data_manager
from gptcache.similarity_evaluation.distance import SearchDistanceEvaluation

dev_path, result_path = sys.argv[1], sys.argv[2]
n = int(sys.argv[3]) if len(sys.argv) > 3 else 10
result = json.load(open(result_path))
threshold = result["system"]["config"]["threshold"]
adapter_hit = {o["id"]: o["hit"] for o in result["outcomes"]}
pairs = [json.loads(l) for l in open(dev_path)]
# one pair per category (first by id), for coverage
picked = [next(g) for _, g in itertools.groupby(sorted(pairs, key=lambda p: (p["category"], p["id"])), key=lambda p: p["category"])][:n]

onnx = Onnx()
calls = {"n": 0}


def stub_llm(*_args, **kwargs):
    calls["n"] += 1
    return {"choices": [{"message": {"role": "assistant", "content": f"fresh-{calls['n']}"}, "finish_reason": "stop", "index": 0}], "usage": {}}


openai.ChatCompletion.llm = stub_llm


def unit(v):
    return v / np.linalg.norm(v)


agree = 0
for p in picked:
    work = tempfile.mkdtemp(prefix="gptcache-verify-")
    os.chdir(work)  # README setup writes sqlite.db / faiss.index into the cwd
    c = Cache()
    c.init(
        embedding_func=onnx.to_embeddings,
        data_manager=get_data_manager(CacheBase("sqlite"), VectorBase("faiss", dimension=onnx.dimension)),
        similarity_evaluation=SearchDistanceEvaluation(),
        config=Config(similarity_threshold=threshold),
    )
    np.random.seed(0)
    body = lambda r: {"model": r.get("model", "model-a"), "messages": ([{"role": "system", "content": r["system"]}] if "system" in r else []) + r["messages"], **r.get("params", {})}
    ra = openai.ChatCompletion.create(cache_obj=c, **body(p["a"]))
    eb = unit(onnx.to_embeddings(p["b"]["messages"][-1]["content"]))
    d_faiss = float(c.data_manager.v.search(eb, top_k=1)[0][0])  # only A is stored at this point
    rb = openai.ChatCompletion.create(cache_obj=c, **body(p["b"]))
    hit = bool(rb.get("gptcache")) and rb["choices"][0]["message"]["content"] == ra["choices"][0]["message"]["content"]
    ea = unit(onnx.to_embeddings(p["a"]["messages"][-1]["content"]))
    cos = float(ea @ eb)
    predicted = (4 - d_faiss) >= 4 * threshold
    same = hit == adapter_hit[p["id"]] and hit == predicted
    agree += same
    print(f"{p['category']:13} {p['label']:6} plain={'hit ' if hit else 'miss'} adapter={'hit ' if adapter_hit[p['id']] else 'miss'} "
          f"cos={cos:.4f} faiss_d={d_faiss:.4f} 2-2cos={2 - 2 * cos:.4f} predicted={'hit ' if predicted else 'miss'} {'OK' if same else 'MISMATCH'}")
print(f"\n{agree}/{len(picked)} decisions match the adapter and the cos >= 2t - 1 prediction (threshold {threshold}, hit iff cos >= {2 * threshold - 1:.2f})")
