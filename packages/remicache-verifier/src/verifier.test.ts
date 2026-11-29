import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileKeyFor, MODELS, modelFile } from './models.js';
import { createCrossEncoderVerifier, scoreFromLogits } from './verifier.js';

describe('scoreFromLogits', () => {
  it('binary models: sigmoid of the single logit, averaged over orders', () => {
    expect(scoreFromLogits('binary', [0], 1)).toBeCloseTo(0.5);
    expect(scoreFromLogits('binary', [10], 1)).toBeGreaterThan(0.99);
    expect(scoreFromLogits('binary', [2, -2], 2)).toBeCloseTo(0.5);
  });
  it('NLI models: entailment probability, the minimum over both directions', () => {
    // rows: [contradiction, entailment, neutral]
    const entailsBoth = [-5, 5, -5, -5, 5, -5];
    const contradicts = [5, -5, -5, -5, 5, -5];
    expect(scoreFromLogits('nli', entailsBoth, 2, 1)).toBeGreaterThan(0.99);
    expect(scoreFromLogits('nli', contradicts, 2, 1)).toBeLessThan(0.01);
  });
});

describe('model registry', () => {
  it('picks the ARM file on arm64 and the AVX2 file on x64, and fails closed elsewhere', () => {
    const spec = MODELS['quora-distilroberta'];
    expect(modelFile(spec, 'arm64')).toBe('model_qint8_arm64');
    expect(modelFile(spec, 'x64')).toBe('model_quint8_avx2');
    expect(() => modelFile(spec, 'ia32')).toThrow(/no model file/);
    expect(() => modelFile(spec, 'x64', 'x64Vnni')).toThrow(/no "x64Vnni" file/);
  });
  it('uses the VNNI file only when the model prefers it and the CPU supports it', () => {
    const spec = MODELS['nli-deberta-xsmall'];
    expect(fileKeyFor(spec, 'x64', true)).toBe('x64Vnni');
    expect(fileKeyFor(spec, 'x64', false)).toBe('x64');
    expect(fileKeyFor(spec, 'arm64', true)).toBe('arm64');
    expect(fileKeyFor({ ...spec, preferVnni: false }, 'x64', true)).toBe('x64');
    expect(fileKeyFor(MODELS['nli-minilm2-l6'], 'x64', true)).toBe('x64'); // no VNNI file
    expect(modelFile(spec, 'x64', 'x64Vnni')).toBe('model_qint8_avx512_vnni');
  });
  it('every model is pinned to a full commit and is at most 150 MB', () => {
    for (const m of Object.values(MODELS)) {
      expect(m.revision).toMatch(/^[0-9a-f]{40}$/);
      expect(m.sizeMb).toBeLessThanOrEqual(150);
    }
  });
});

// Runs only where the model is already cached (locally after `bench verifier-scores`, and in CI
// after the verifier latency step). Never downloads in the unit test run.
const cacheDir = join(import.meta.dirname, '..', '..', '..', '.cache', 'models');
const cached = (key: keyof typeof MODELS) =>
  existsSync(
    join(cacheDir, MODELS[key].id, MODELS[key].revision, 'onnx', `${modelFile(MODELS[key])}.onnx`),
  );

describe.skipIf(!cached('nli-deberta-xsmall'))('real model (cached only)', () => {
  it('scores a duplicate above a different question', async () => {
    const v = await createCrossEncoderVerifier({ cacheDir }); // the default model
    const same = await v.score('How do I learn Python?', 'What is the best way to learn Python?');
    const diff = await v.score('How do I learn Python?', 'How do I learn Java?');
    expect(same).toBeGreaterThan(diff);
  });
});
