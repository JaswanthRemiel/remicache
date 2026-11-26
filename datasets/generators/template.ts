// Seed markup: [[category:base|alt|alt|=synonym]]. Alternatives change the meaning (reject pairs);
// "="-prefixed synonyms keep it (reuse pairs). A ">"-prefixed alternative is one the base's answer
// also covers (e.g. "while keeping" order covers "without keeping"): reuse when the base side is
// cached, reject the other way.
export const SLOT_CATEGORIES = [
  'number',
  'unit',
  'negation',
  'entity',
  'comparative',
  'temporal',
  'quantifier',
  'target_format',
] as const;
export type SlotCategory = (typeof SLOT_CATEGORIES)[number];

export interface Slot {
  category: SlotCategory;
  base: string;
  alts: string[];
  /** Alternatives (also listed in `alts`) whose request the base's answer also satisfies. */
  covered: string[];
  syns: string[];
}

export interface Template {
  parts: string[]; // text around slots: parts.length === slots.length + 1
  slots: Slot[];
}

const SLOT = /\[\[([^:\]]+):([^\]]*)\]\]/g;

export function parseTemplate(text: string): Template {
  const parts: string[] = [];
  const slots: Slot[] = [];
  let last = 0;
  for (const m of text.matchAll(SLOT)) {
    const [whole, category = '', body = ''] = m;
    if (!(SLOT_CATEGORIES as readonly string[]).includes(category))
      throw new Error(`unknown slot category "${category}" in: ${text}`);
    const [base = '', ...rest] = body.split('|').map((s) => s.trim());
    const alts = rest.filter((s) => !s.startsWith('=')).map((s) => s.replace(/^>\s*/, ''));
    const covered = rest.filter((s) => s.startsWith('>')).map((s) => s.slice(1).trim());
    const syns = rest.filter((s) => s.startsWith('=')).map((s) => s.slice(1).trim());
    if (base === '' || [...alts, ...syns].some((s) => s === ''))
      throw new Error(`empty value in slot ${whole} in: ${text}`);
    if (alts.length + syns.length === 0) throw new Error(`slot ${whole} has no alternatives`);
    if (new Set([base, ...alts, ...syns]).size !== 1 + alts.length + syns.length)
      throw new Error(`repeated value in slot ${whole}`);
    parts.push(text.slice(last, m.index));
    slots.push({ category: category as SlotCategory, base, alts, covered, syns });
    last = m.index + whole.length;
  }
  parts.push(text.slice(last));
  if (parts.some((p) => p.includes('[[') || p.includes(']]')))
    throw new Error(`malformed slot markup in: ${text}`);
  return { parts, slots };
}

/** Renders the template with every slot at its base value, except an optional override. */
export function render(t: Template, override?: { slot: number; value: string }): string {
  return t.parts
    .map((part, i) => {
      if (i === t.slots.length) return part;
      const value = override?.slot === i ? override.value : (t.slots[i]?.base ?? '');
      return part + value;
    })
    .join('');
}
