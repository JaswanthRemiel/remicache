import { contextGuard, finalUserMessage } from './context.js';
import { comparativesGuard } from './guards/comparatives.js';
import { directionGuard } from './guards/direction.js';
import { entitiesGuard } from './guards/entities.js';
import { negationGuard } from './guards/negation.js';
import { numbersGuard } from './guards/numbers.js';
import { quantifiersGuard } from './guards/quantifiers.js';
import { targetFormatGuard } from './guards/target-format.js';
import { temporalGuard } from './guards/temporal.js';
import { unitsGuard } from './guards/units.js';
import type { Guard } from './guards/util.js';
import { policyGate } from './policy.js';
import { PRESETS } from './presets.js';
import { analyze } from './text/analyze.js';
import { vocabulary } from './text/vocabulary.js';
import {
  type CheckInput,
  type Checker,
  type CheckerOptions,
  type Decision,
  GUARD_NAMES,
  type GuardName,
  type Reason,
  type Stage,
} from './types.js';

/** Guards in the order they run: cheap and precise first, entities (most false-reject-prone) last. */
const GUARDS: Record<GuardName, Guard> = {
  numbers: numbersGuard,
  units: unitsGuard,
  negation: negationGuard,
  quantifiers: quantifiersGuard,
  comparatives: comparativesGuard,
  direction: directionGuard,
  temporal: temporalGuard,
  targetFormat: targetFormatGuard,
  entities: entitiesGuard,
};

export const DEFAULT_LATENCY_BUDGET_MS = 50;
export const DEFAULT_LATENCY_BUDGET_WITH_VERIFIER_MS = 100;

class BudgetExceeded extends Error {}

export function createChecker(options: CheckerOptions = {}): Checker {
  const policy = options.policy ?? {};
  const useContext = options.context ?? true;
  const typoTolerance = options.typoTolerance ?? true;
  const verifier = options.verifier;
  const budget =
    options.latencyBudgetMs ??
    (verifier ? DEFAULT_LATENCY_BUDGET_WITH_VERIFIER_MS : DEFAULT_LATENCY_BUDGET_MS);
  const guards = GUARD_NAMES.filter((g) => options.guards?.[g] ?? true);
  const preset = PRESETS[options.preset ?? 'balanced'];
  const mode = options.verifierMode ?? preset.verifierMode;
  const bands = options.bands ?? preset.bands;
  const verifierThreshold =
    options.verifierThreshold ?? verifier?.thresholds[options.preset ?? 'balanced'];
  const warnings =
    options.preset !== undefined && !verifier
      ? [`NO_VERIFIER: preset ${options.preset} runs the guards only`]
      : undefined;

  return {
    async check(input: CheckInput): Promise<Decision> {
      // Load the word list before timing, so the first check isn't charged for it.
      try {
        vocabulary();
      } catch {
        /* reported as an error below */
      }
      const t0 = performance.now();
      const done = (
        verdict: Decision['verdict'],
        stage: Stage,
        reasons: Reason[],
        extra: Partial<Decision> = {},
      ): Decision => ({
        verdict,
        stage,
        reasons,
        ...(input.similarity !== undefined ? { similarity: input.similarity } : {}),
        ...extra,
        ...(warnings ? { warnings } : {}),
        latencyMs: performance.now() - t0,
      });
      const tick = () => {
        if (performance.now() - t0 > budget) throw new BudgetExceeded();
      };
      try {
        const p = policyGate(input, policy);
        if (p) return done('reject', 'policy', [p]);
        if (useContext) {
          const c = contextGuard(input.incoming, input.cached);
          if (c) return done('reject', 'context', [c]);
        }
        tick();
        const incomingText = finalUserMessage(input.incoming) ?? '';
        const cachedText = finalUserMessage(input.cached) ?? '';
        const a = analyze(incomingText, { typoTolerance });
        const b = analyze(cachedText, { typoTolerance });
        for (const g of guards) {
          tick();
          const r = GUARDS[g](a, b, { typoTolerance });
          if (r) return done('reject', 'guards', [r]);
        }
        tick();
        if (!verifier) return done('reuse', 'guards', []);

        // Similarity bands, then the verifier. Both run after the guards, so neither can undo a
        // guard's rejection: they can only turn a reuse into a reject.
        const sim = input.similarity;
        if (bands.low !== undefined && sim !== undefined && sim < bands.low)
          return done('reject', 'similarity', [
            { code: 'BELOW_LOW_BAND', detail: `${sim.toFixed(3)} < ${String(bands.low)}` },
          ]);
        if (mode === 'gray' && bands.high !== undefined && sim !== undefined && sim >= bands.high)
          return done('reuse', 'similarity', []);
        const remaining = budget - (performance.now() - t0);
        let timer: ReturnType<typeof setTimeout> | undefined;
        const score = await Promise.race([
          verifier.score(cachedText, incomingText),
          new Promise<never>((_, rej) => {
            timer = setTimeout(
              () => {
                rej(new BudgetExceeded());
              },
              Math.max(0, remaining),
            );
          }),
        ]).finally(() => {
          clearTimeout(timer);
        });
        tick();
        const threshold = verifierThreshold ?? 0.5;
        const info = { verifier: { name: verifier.name, score } };
        if (!(score >= threshold))
          return done(
            'reject',
            'verifier',
            [
              {
                code: 'VERIFIER_DIFFERENT',
                detail: `score ${score.toFixed(3)} < ${String(threshold)}`,
              },
            ],
            info,
          );
        return done('reuse', 'verifier', [], info);
      } catch (err) {
        const reason: Reason =
          err instanceof BudgetExceeded
            ? { code: 'LATENCY_BUDGET', detail: `over ${String(budget)} ms` }
            : { code: 'INTERNAL_ERROR', detail: err instanceof Error ? err.message : String(err) };
        return done('reject', 'error', [reason]);
      }
    },
  };
}
