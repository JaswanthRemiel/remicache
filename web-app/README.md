# remicache.remiel.in

The RemiCache website: a landing page and the docs. Next.js and Fumadocs, deployed to Cloudflare
Workers with OpenNext, the same setup as remimem.remiel.in.

The site is kept apart from the packages:

- It has its own `package.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml`, so it is **not** part
  of the repo's pnpm workspace. The root `pnpm install`, lint, typecheck and tests never touch it.
- The repo's CI (`.github/workflows/ci.yml`) ignores pushes and PRs that change only `web-app/**`.
- Cloudflare builds the site only when the watched paths below change. Package releases don't
  deploy the site, except through `CHANGELOG.md` (the changelog page).

## Develop

```sh
cd web-app
corepack pnpm install
corepack pnpm dev        # http://localhost:3000
corepack pnpm preview    # the production build on the local Workers runtime (workerd)
corepack pnpm types:check
```

`scripts/sync-content.mjs` runs before `dev` and `build`. It copies `../CHANGELOG.md` into
`content/docs/changelog.md` and two charts from `../results/charts/` into `public/charts/` (in their
dark palette). Both outputs are gitignored, so the repo keeps one source for each.

Every number on the site comes from the project README and the reports in `results/`. Every example
pair and verdict was produced by the published checker. Keep it that way when editing.

## Deploy: one-time Cloudflare setup (Workers Builds)

In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository**, pick
`JaswanthRemiel/remicache`, then set:

| setting                 | value                                                         |
| ----------------------- | ------------------------------------------------------------- |
| Project (Worker) name   | `remicache` (must match `name` and the self-reference `service` in `wrangler.jsonc`) |
| Root directory / path   | `web-app`                                                     |
| Build command           | `pnpm exec opennextjs-cloudflare build`                       |
| Deploy command          | `pnpm exec opennextjs-cloudflare deploy`                      |
| Production branch       | `main`                                                        |
| Non-production branches | **off** (no preview builds for every branch)                  |
| Build watch paths       | include `web-app/*`, `CHANGELOG.md` and `results/charts/*`    |

- The build watch paths are what stop unrelated pushes (packages, docs, results) from building
  the site. Check that the dashboard's wildcard covers subfolders of `web-app/`.
- The build needs Node 22 or later and pnpm. If the build image picks an older pnpm than the
  `packageManager` field (`pnpm@12.23.0`), set the `PNPM_VERSION` build variable.
- **Domain:** `wrangler.jsonc` routes `remicache.remiel.in` as a custom domain. Cloudflare creates the
  DNS record on the first deploy, as long as the `remiel.in` zone is on the same account.
- No secrets or environment variables are needed. The site makes no runtime calls.

Manual deploy from your machine instead: `corepack pnpm run deploy`. It needs `wrangler login`, and
`pnpm` on your PATH (run `corepack enable` once), because OpenNext's deploy step calls
`pnpm exec wrangler`. Plain `pnpm deploy` is a different, built-in pnpm command.

`dev`, `build` and `preview` work without `pnpm` on the PATH: the build runs through
`buildCommand: 'npm run build'` in `open-next.config.ts`, and `preview` calls `wrangler dev`
directly.
