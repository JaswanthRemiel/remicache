# remicache-verifier

Optional verifier for [`remicache`](https://www.npmjs.com/package/remicache): a small local
cross-encoder that runs after the structural guards and can only turn a `reuse` into a
`reject`, never the reverse.

- Model: `cross-encoder/nli-deberta-v3-xsmall` (Apache-2.0), pinned revision `a150876`, int8
  ONNX, 87.4 MB, downloaded from Hugging Face on first use and cached. "Same question" means
  entailment, cached → incoming.
- Runs on CPU through Transformers.js. On x86 CPUs with AVX-512 VNNI it uses the VNNI file,
  elsewhere AVX2. On ARM it uses the ARM file.

```sh
npm install remicache remicache-verifier
```

```ts
import { createChecker } from 'remicache';
import { createCrossEncoderVerifier } from 'remicache-verifier';

const verifier = await createCrossEncoderVerifier({ cacheDir: '.cache/models' });
const checker = createChecker({ preset: 'balanced', verifier });
```

Presets (`strict`, `balanced`, `lenient`) set how the verifier is used and its threshold. They
never relax the guards. Measured latency per check with the verifier: p50 0.17 ms, p99 11.3 ms on
an Apple M5. Per verifier call on GitHub's x86 runners with AVX-512 VNNI: p99 17.2–22.7 ms; with
the AVX2 file, p99 28.2 ms. Details, results and limitations are in the
[project README](https://github.com/JaswanthRemiel/remicache#readme).

Node 22+. MIT (code). The model is Apache-2.0 and is not bundled.
