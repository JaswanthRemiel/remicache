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

class BudgetExceeded extends Error {}

export function createChecker(options: CheckerOptions = {}): Checker {
  const policy = options.policy ?? {};
  const useContext = options.context ?? true;
  const typoTolerance = options.typoTolerance ?? true;
  const budget = options.latencyBudgetMs ?? DEFAULT_LATENCY_BUDGET_MS;
  const guards = GUARD_NAMES.filter((g) => options.guards?.[g] ?? true);

  return {
    check(input: CheckInput): Promise<Decision> {
      // Load the word list before timing, so the first check isn't charged for it.
      try {
        vocabulary();
      } catch {
        /* reported as an error below */
      }
      const t0 = performance.now();
      const done = (verdict: Decision['verdict'], stage: Stage, reasons: Reason[]): Decision => ({
        verdict,
        stage,
        reasons,
        ...(input.similarity !== undefined ? { similarity: input.similarity } : {}),
        latencyMs: performance.now() - t0,
      });
      const tick = () => {
        if (performance.now() - t0 > budget) throw new BudgetExceeded();
      };
      try {
        const p = policyGate(input, policy);
        if (p) return Promise.resolve(done('reject', 'policy', [p]));
        if (useContext) {
          const c = contextGuard(input.incoming, input.cached);
          if (c) return Promise.resolve(done('reject', 'context', [c]));
        }
        tick();
        const a = analyze(finalUserMessage(input.incoming) ?? '', { typoTolerance });
        const b = analyze(finalUserMessage(input.cached) ?? '', { typoTolerance });
        for (const g of guards) {
          tick();
          const r = GUARDS[g](a, b, { typoTolerance });
          if (r) return Promise.resolve(done('reject', 'guards', [r]));
        }
        tick();
        return Promise.resolve(done('reuse', 'guards', []));
      } catch (err) {
        const reason: Reason =
          err instanceof BudgetExceeded
            ? { code: 'LATENCY_BUDGET', detail: `over ${String(budget)} ms` }
            : { code: 'INTERNAL_ERROR', detail: err instanceof Error ? err.message : String(err) };
        return Promise.resolve(done('reject', 'error', [reason]));
      }
    },
  };
}
