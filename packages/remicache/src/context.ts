import type { Message, Reason, RequestShape } from './types.js';

/** Whitespace collapsed, trimmed, lowercased. */
export const normalizeText = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Explicit values equal to the usual provider defaults, dropped before comparing params. */
const PARAM_DEFAULTS: Record<string, unknown> = {
  top_p: 1,
  n: 1,
  presence_penalty: 0,
  frequency_penalty: 0,
};
/** Params that change how a response is delivered, not what it says. */
const DELIVERY_PARAMS = new Set(['stream']);

export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined)
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonicalJson(x)}`)
      .join(',')}}`;
  const json: unknown = JSON.stringify(v); // undefined for functions etc., despite its type
  return typeof json === 'string' ? json : 'null';
}

function params(r: RequestShape): string {
  const p = Object.fromEntries(
    Object.entries(r.params ?? {}).filter(
      ([k, v]) => !DELIVERY_PARAMS.has(k) && !(k in PARAM_DEFAULTS && PARAM_DEFAULTS[k] === v),
    ),
  );
  return canonicalJson(p);
}

const systemText = (r: RequestShape) =>
  normalizeText(
    [r.system ?? '', ...r.messages.filter((m) => m.role === 'system').map((m) => m.content)].join(
      '\n',
    ),
  );

const turns = (r: RequestShape): Message[] => r.messages.filter((m) => m.role !== 'system');

/** The final user message, or undefined if the conversation doesn't end with one. */
export function finalUserMessage(r: RequestShape): string | undefined {
  const last = turns(r).at(-1);
  return last?.role === 'user' ? last.content : undefined;
}

/**
 * Everything except the final user message must match: model, system prompt, tools, params
 * (explicit defaults dropped) and earlier turns (whitespace and case normalized).
 */
export function contextGuard(incoming: RequestShape, cached: RequestShape): Reason | undefined {
  if ((incoming.model ?? '').trim() !== (cached.model ?? '').trim())
    return {
      code: 'MODEL_MISMATCH',
      detail: `${incoming.model ?? '(none)'} vs ${cached.model ?? '(none)'}`,
    };
  if (systemText(incoming) !== systemText(cached))
    return { code: 'SYSTEM_PROMPT_MISMATCH', detail: 'system prompts differ' };
  if (canonicalJson(incoming.tools ?? null) !== canonicalJson(cached.tools ?? null))
    return { code: 'TOOLS_MISMATCH', detail: 'tool definitions differ' };
  const pi = params(incoming);
  const pc = params(cached);
  if (pi !== pc) return { code: 'PARAMS_MISMATCH', detail: `${pi} vs ${pc}` };
  if (finalUserMessage(incoming) === undefined || finalUserMessage(cached) === undefined)
    return {
      code: 'NO_FINAL_USER_MESSAGE',
      detail: 'a conversation does not end with a user message',
    };
  const hi = turns(incoming).slice(0, -1);
  const hc = turns(cached).slice(0, -1);
  if (
    hi.length !== hc.length ||
    hi.some((m, i) => {
      const c = hc.at(i);
      return !c || m.role !== c.role || normalizeText(m.content) !== normalizeText(c.content);
    })
  )
    return {
      code: 'HISTORY_MISMATCH',
      detail: `earlier turns differ (${String(hi.length)} vs ${String(hc.length)} turns)`,
    };
  return undefined;
}
