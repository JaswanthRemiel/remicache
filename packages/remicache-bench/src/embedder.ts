export interface Embedder {
  /** Stable description recorded in results (model id, revision, dtype). */
  info: Record<string, string>;
  /** Unit-length vectors, one per text. */
  embed(texts: string[]): Promise<Float32Array[]>;
}

export const DEFAULT_EMBEDDING_MODEL = {
  model: 'Xenova/all-MiniLM-L6-v2',
  revision: '751bff37182d3f1213fa05d7196b954e230abad9',
  dtype: 'fp32',
} as const;

/** Local Transformers.js (ONNX) sentence embedder: mean pooling + L2 normalization. */
export async function createTransformersEmbedder(
  opts: { model?: string; revision?: string; cacheDir?: string } = {},
): Promise<Embedder> {
  const { pipeline, env } = await import('@huggingface/transformers');
  const model = opts.model ?? DEFAULT_EMBEDDING_MODEL.model;
  const revision = opts.revision ?? DEFAULT_EMBEDDING_MODEL.revision;
  if (opts.cacheDir !== undefined) env.cacheDir = opts.cacheDir;
  const extractor = await pipeline('feature-extraction', model, { dtype: 'fp32', revision });
  return {
    info: { model, revision, dtype: 'fp32', pooling: 'mean', normalize: 'true' },
    async embed(texts) {
      const out = await extractor(texts, { pooling: 'mean', normalize: true });
      const dims = out.dims[1] ?? 0;
      const data = out.data as Float32Array;
      return texts.map((_, i) => data.slice(i * dims, (i + 1) * dims));
    },
  };
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
