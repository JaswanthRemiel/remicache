import type { CheckInput, PolicyOptions, Reason } from './types.js';

/** Requests whose answers must not be reused at all, whatever the cached entry. */
export function policyGate(input: CheckInput, opts: PolicyOptions): Reason | undefined {
  const temperature = input.incoming.params?.temperature;
  if (temperature === undefined) {
    if (!opts.allowMissingTemperature)
      return {
        code: 'TEMPERATURE_MISSING',
        detail: 'no temperature set (provider defaults are usually > 0)',
      };
  } else if (typeof temperature !== 'number' || Number.isNaN(temperature)) {
    return { code: 'TEMPERATURE_INVALID', detail: `temperature ${JSON.stringify(temperature)}` };
  } else if (temperature > 0 && !opts.allowNonZeroTemperature) {
    return { code: 'TEMPERATURE_NONZERO', detail: `temperature ${String(temperature)}` };
  }
  if (input.meta?.cachedResponseHadToolCalls && !opts.allowToolCalls)
    return { code: 'TOOL_CALLS', detail: 'the cached response contained tool calls' };
  const route = input.meta?.route;
  if (route !== undefined && opts.neverCacheRoutes?.includes(route))
    return { code: 'NEVER_CACHE_ROUTE', detail: route };
  return undefined;
}
