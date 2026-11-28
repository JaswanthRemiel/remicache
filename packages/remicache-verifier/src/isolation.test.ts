// Anti-overfitting guard: like remicache, the verifier sees only plain text. It may not import
// generator code, seed markup, perturbation metadata, the benchmark, or anything else outside
// this package's src/ except its declared (peer) dependencies (see docs/DECISIONS.md).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcDir = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(srcDir, '..', 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const allowedBare = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {}),
]);
// Test files may also use devDependencies (vitest); runtime code may not.
const allowedInTests = new Set(['vitest', ...Object.keys(pkg.devDependencies ?? {})]);

// Matches static imports/exports (a `from '…'` only in a statement starting with import or
// export, so strings like ['to', 'from'] in code don't count), bare imports, dynamic import()
// and require().
const SPECIFIER =
  /(?:^\s*(?:import|export)\b[^;'"]*?\bfrom\s*|^\s*import\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/gm;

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
    const isTestOnly =
      /\.test(-util)?\.ts$/.test(file) && name !== undefined && allowedInTests.has(name);
    if (name === undefined || (!allowedBare.has(name) && !isTestOnly)) bad.push(spec);
  }
  return bad;
}

describe('@remicache/verifier package isolation', () => {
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
      "import type { Verifier } from 'remicache';", // the peer dependency: allowed
      "const roles = { from: ['flow', 'from'], to: ['flow', 'to'] };", // not an import
      'import {',
      '  a,',
      "} from '../../../remicache-bench/src/multi.js';",
    ].join('\n');
    expect(forbiddenImports(f, code)).toEqual([
      '../../../../datasets/generators/number.js',
      '../../seeds.json',
      'remicache-bench',
      '../../../remicache-bench/src/index.js',
      '../../../remicache-bench/src/multi.js',
    ]);
  });
});
