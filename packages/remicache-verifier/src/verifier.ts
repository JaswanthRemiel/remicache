import type { Preset, Verifier } from 'remicache';
import {
  DEFAULT_MODEL,
  type ModelKey,
  type ModelKind,
  MODELS,
  type ModelSpec,
  modelFile,
} from './models.js';

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * P(same question) from a batch of logits. Binary models: sigmoid of each row's single logit,
 * averaged over rows (one row per order scored). NLI models: softmax per row, entailment
 * probability, minimum over rows (both directions must entail).
 */
export function scoreFromLogits(
  kind: ModelKind,
  logits: ArrayLike<number>,
  rows: number,
  entailmentIndex = 1,
): number {
  const cols = logits.length / rows;
  const perRow: number[] = [];
  for (let r = 0; r < rows; r++) {
    const row = Array.from({ length: cols }, (_, c) => logits[r * cols + c] ?? Number.NaN);
    if (kind === 'binary') perRow.push(sigmoid(row[0] ?? Number.NaN));
    else {
      const m = Math.max(...row);
      const exps = row.map((x) => Math.exp(x - m));
      const sum = exps.reduce((s, x) => s + x, 0);
      perRow.push((exps[entailmentIndex] ?? Number.NaN) / sum);
    }
  }
  return kind === 'binary'
    ? perRow.reduce((s, x) => s + x, 0) / perRow.length
    : Math.min(...perRow);
}

export interface CrossEncoderVerifier extends Verifier {
  info: {
    model: string;
    revision: string;
    file: string;
    arch: string;
    kind: ModelKind;
    symmetric: boolean;
  };
}

export interface CrossEncoderOptions {
  /** Default: the model chosen on dev (`DEFAULT_MODEL`). */
  model?: ModelKey;
  /** Where downloaded model files are cached. */
  cacheDir?: string;
  /**
   * Score both orders in one batched call: binary models average them, NLI models take the
   * minimum (both directions must entail). Default: true for NLI models, false for binary ones.
   * One direction scores cached → incoming only.
   */
  symmetric?: boolean;
  thresholds?: Record<Preset, number>;
  /** Override the CPU architecture used to pick the ONNX file (for tests). */
  arch?: string;
}

/** Loads a pinned cross-encoder and returns a remicache Verifier. Loading happens here, not per call. */
export async function createCrossEncoderVerifier(
  opts: CrossEncoderOptions = {},
): Promise<CrossEncoderVerifier> {
  const spec: ModelSpec = MODELS[opts.model ?? DEFAULT_MODEL];
  const arch = opts.arch ?? process.arch;
  const file = modelFile(spec, arch);
  const { AutoTokenizer, AutoModelForSequenceClassification, env } =
    await import('@huggingface/transformers');
  if (opts.cacheDir !== undefined) env.cacheDir = opts.cacheDir;
  const tokenizer = await AutoTokenizer.from_pretrained(spec.id, { revision: spec.revision });
  const model = await AutoModelForSequenceClassification.from_pretrained(spec.id, {
    revision: spec.revision,
    dtype: 'fp32', // no suffix: the file stem below names the exact ONNX file
    model_file_name: file,
  });
  const id2label = (model.config as { id2label?: Record<string, string> }).id2label ?? {};
  const entailmentIndex = Number(
    Object.entries(id2label).find(([, l]) => l.toLowerCase() === 'entailment')?.[0] ?? 1,
  );
  const symmetric = opts.symmetric ?? spec.kind === 'nli';
  const scoreBatch = async (cached: string, incoming: string): Promise<number> => {
    const first = symmetric ? [cached, incoming] : [cached];
    const second = symmetric ? [incoming, cached] : [incoming];
    const inputs = tokenizer(first, { text_pair: second, padding: true, truncation: true });
    const out = (await model(inputs)) as { logits: { data: ArrayLike<number> } };
    return scoreFromLogits(spec.kind, out.logits.data, first.length, entailmentIndex);
  };
  return {
    name: `${spec.id}@${spec.revision.slice(0, 7)} (${file}, ${symmetric ? 'both directions' : 'one direction'})`,
    thresholds: opts.thresholds ?? spec.thresholds,
    info: { model: spec.id, revision: spec.revision, file, arch, kind: spec.kind, symmetric },
    score: scoreBatch,
  };
}
