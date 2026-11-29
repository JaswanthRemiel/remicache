// Candidate cross-encoders, pinned to a commit. Licences and training data are recorded in
// datasets/LICENSES.md. Each repo ships an ARM and an x86 (AVX2) int8 file; fp32 is "model".
import type { Preset } from 'remicache';

export type ModelKind = 'binary' | 'nli';

export interface ModelSpec {
  id: string;
  revision: string;
  /** 'binary': one logit, sigmoid = P(same). 'nli': entailment probability (min over directions). */
  kind: ModelKind;
  /** ONNX file stem under onnx/ per process.arch; "model" is the fp32 export. */
  files: { arm64: string; x64: string };
  sizeMb: number;
  /** Score at or above which the questions count as the same, per preset (tuned on dev). */
  thresholds: Record<Preset, number>;
}

const INT8 = { arm64: 'model_qint8_arm64', x64: 'model_quint8_avx2' };
const FP32 = { arm64: 'model', x64: 'model' };
/** Candidates not chosen in M5 keep neutral thresholds; tune before using them. */
const UNTUNED: Record<Preset, number> = { strict: 0.5, balanced: 0.5, lenient: 0.5 };

export const MODELS = {
  'quora-distilroberta': {
    id: 'cross-encoder/quora-distilroberta-base',
    revision: 'f62e7a4b20b97195c2868e53ec59126df5eac743',
    kind: 'binary',
    files: INT8,
    sizeMb: 82.8,
    thresholds: UNTUNED,
  },
  'stsb-tinybert': {
    id: 'cross-encoder/stsb-TinyBERT-L4',
    revision: '1f478482145797a0cac02d6b9ab3c65c9d25fb1e',
    kind: 'binary',
    files: INT8,
    sizeMb: 14.7,
    thresholds: UNTUNED,
  },
  'stsb-tinybert-fp32': {
    id: 'cross-encoder/stsb-TinyBERT-L4',
    revision: '1f478482145797a0cac02d6b9ab3c65c9d25fb1e',
    kind: 'binary',
    files: FP32,
    sizeMb: 57.5,
    thresholds: UNTUNED,
  },
  'nli-deberta-xsmall': {
    id: 'cross-encoder/nli-deberta-v3-xsmall',
    revision: 'a150876415327c80daeff35ca6f68f5ed8cf5c24',
    kind: 'nli',
    files: INT8,
    sizeMb: 87.4,
    // Set on dev guard-passed pairs (ARM file): the highest threshold costing at most 10 / 5 / 2
    // points of end-to-end true hits versus guards alone. See docs/DECISIONS.md (M5).
    thresholds: { strict: 0.2514, balanced: 0.0321, lenient: 0.0045 },
  },
  'nli-minilm2-l6': {
    id: 'cross-encoder/nli-MiniLM2-L6-H768',
    revision: 'b95119ce93d3e065de6214e38cd4a97b0f2f2c6d',
    kind: 'nli',
    files: INT8,
    sizeMb: 82.8,
    thresholds: UNTUNED,
  },
  'nli-distilroberta': {
    id: 'cross-encoder/nli-distilroberta-base',
    revision: 'b14d131f9d32668a5e6a982729b57ff6ed5dfcbd',
    kind: 'nli',
    files: INT8,
    sizeMb: 82.8,
    thresholds: UNTUNED,
  },
} as const satisfies Record<string, ModelSpec>;

export type ModelKey = keyof typeof MODELS;

/** Chosen on dev (M5): best discrimination on all dev pairs, templated and freeform. */
export const DEFAULT_MODEL: ModelKey = 'nli-deberta-xsmall';

/** The ONNX file stem for this CPU architecture. Fails closed on anything else. */
export function modelFile(spec: ModelSpec, arch: string = process.arch): string {
  if (arch === 'arm64') return spec.files.arm64;
  if (arch === 'x64') return spec.files.x64;
  throw new Error(`@remicache/verifier: no model file for CPU architecture "${arch}"`);
}
