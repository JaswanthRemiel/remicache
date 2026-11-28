import type { Bands, Preset } from './types.js';

/**
 * What a preset may set: verifier mode and bands only (the verifier threshold comes from the
 * verifier's own per-preset thresholds). The type has no policy, context or guard fields, so a
 * preset can't relax them; presets.test.ts checks this at runtime too.
 */
export interface PresetConfig {
  verifierMode: 'gray' | 'all';
  bands: Bands;
}

/** Tuned on dev; see docs/DECISIONS.md (M5). */
export const PRESETS: Record<Preset, PresetConfig> = {
  strict: { verifierMode: 'all', bands: {} },
  balanced: { verifierMode: 'all', bands: {} },
  lenient: { verifierMode: 'gray', bands: { high: 0.95 } },
};
