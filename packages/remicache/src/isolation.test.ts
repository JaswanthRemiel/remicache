// Anti-overfitting guard: the checker must only ever see plain requests. It may not import
// generator code, seed markup, perturbation metadata, the benchmark, or anything else outside
// this package's src/ (see docs/DECISIONS.md).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcDir = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(srcDir, '..', 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>;
};
const allowedBare = new Set(Object.keys(pkg.dependencies ?? {}));

// Matches static imports/exports, dynamic import() and require().
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;

export function forbiddenImports(file: string, code: string): string[] {
  const bad: string[] = [];
  for (const [, spec] of code.matchAll(SPECIFIER)) {
    if (spec === undefined || spec.startsWith('node:')) continue;
    if (spec.startsWith('.')) {
      const rel = relative(srcDir, resolve(dirname(file), spec));
      if (rel.startsWith('..')) bad.push(spec);
      continue;
    }
    const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    const isTestOnly = file.endsWith('.test.ts') && name === 'vitest';
    if (name === undefined || (!allowedBare.has(name) && !isTestOnly)) bad.push(spec);
  }
  return bad;
}

describe('remicache package isolation', () => {
  it('imports nothing outside its own src/ except declared dependencies and node builtins', () => {
    // This file is skipped: its fixture strings below are deliberately forbidden imports.
    const files = readdirSync(srcDir, { recursive: true, encoding: 'utf8' }).filter(
      (f) => /\.[cm]?[jt]s$/.test(f) && f !== 'isolation.test.ts',
    );
    const violations = files.flatMap((f) => {
      const abs = join(srcDir, f);
      return forbiddenImports(abs, readFileSync(abs, 'utf8')).map((s) => `${f}: ${s}`);
    });
    expect(violations).toEqual([]);
  });

  it('flags generator, dataset and benchmark imports', () => {
    const f = join(srcDir, 'guards', 'x.ts');
    const code = [
      "import { perturb } from '../../../../datasets/generators/number.js';",
      "import seeds from '../../seeds.json';",
      "export * from 'remicache-bench';",
      "const g = await import('../../../remicache-bench/src/index.js');",
      "import { ok } from './ok.js';",
      "import { readFileSync } from 'node:fs';",
    ].join('\n');
    expect(forbiddenImports(f, code)).toEqual([
      '../../../../datasets/generators/number.js',
      '../../seeds.json',
      'remicache-bench',
      '../../../remicache-bench/src/index.js',
    ]);
  });
});
