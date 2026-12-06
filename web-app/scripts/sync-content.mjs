// Copies files the site shows from the repo root, so they have one source:
// CHANGELOG.md becomes the changelog page, and the test-split charts go to public/charts/
// (in their dark palette).
// Cloudflare clones the whole repo, so ../ exists in its builds too.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(web, '..');

const source = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
// keep only the release sections: the file's own intro is about the release workflow
const releases = source.slice(source.search(/^## \[/m)).replace(/^## \[(\d+\.\d+\.\d+)\]/gm, '## $1');
const changelog = `The three packages share one version number and are released together.\n\n${releases}`;
writeFileSync(
  join(web, 'content/docs/changelog.md'),
  `---\ntitle: Changelog\ndescription: Every release of remicache, remicache-verifier and remicache-bench.\n---\n\n${changelog}`,
);

const charts = ['threshold-curve-test.svg', 'threshold-curve-test-crowded.svg'];
mkdirSync(join(web, 'public/charts'), { recursive: true });
for (const c of charts) {
  const svg = readFileSync(join(root, 'results/charts', c), 'utf8');
  // The site is dark only: apply the charts' (validated) dark palette always, not per OS setting.
  const dark = svg.replace(/@media \(prefers-color-scheme: dark\)\{([\s\S]*?)\n {2}\}/, '$1');
  if (dark === svg) throw new Error(`${c}: dark-mode block not found`);
  writeFileSync(join(web, 'public/charts', c), dark);
}

console.log(`synced changelog and ${charts.length} charts`);
