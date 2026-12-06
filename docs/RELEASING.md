# Releasing

Three packages are released together, always with the same version, in this order:
`remicache`, then `remicache-verifier`, then `remicache-bench`, because each depends on the
ones before it.

- **v0.1.0** is published by hand by the maintainer. npm trusted publishing is configured per
  package, so the packages have to exist on npm first.
- **Later versions** are published by `.github/workflows/release.yml` when a `vX.Y.Z` tag is
  pushed. The workflow uses npm trusted publishing (OIDC), so there is no `NPM_TOKEN` secret.

## 1. v0.1.0: manual publish

From the repo root, on `main`, with a clean working tree. `pnpm publish` refuses to run if the
tree is dirty or the branch isn't `main`. It also replaces `workspace:` versions with real ones
and runs the bench's `prepack`, which bundles the dataset.

```sh
git status                      # clean, on main, at the release commit
corepack pnpm install --frozen-lockfile
corepack pnpm lint && corepack pnpm typecheck && corepack pnpm test && corepack pnpm build

npm login                       # the maintainer's account
npm whoami                      # must print: jaswanthremiel

(cd packages/remicache          && corepack pnpm publish --access public)
(cd packages/remicache-verifier && corepack pnpm publish --access public)
(cd packages/remicache-bench    && corepack pnpm publish --access public)
```

If npm asks for a one-time password, add `--otp=<code>` to that `publish` command. If a command
fails part way through, rerun only the packages that are not on npm yet, in the same order.

### Check each package on npm

```sh
npm view remicache          version dependencies          # 0.1.0, no dependencies
npm view remicache-verifier version dependencies peerDependencies
npm view remicache-bench    version dependencies bin      # depends on remicache 0.1.0 and remicache-verifier 0.1.0
```

Then install all three in an empty folder outside the repo, so nothing resolves from the
workspace:

```sh
mkdir /tmp/remicache-check && cd /tmp/remicache-check
npm init -y >/dev/null
npm install remicache remicache-verifier remicache-bench
node -e "import('remicache').then(m => console.log(Object.keys(m)))"   # createChecker, PRESETS, ...
npx remicache-bench --help
```

Also open the three package pages on npmjs.com and check that the README, the licence and the
repository link look right.

## 2. One-time setup, after v0.1.0 exists on npm

Do this before pushing any `v*` tag.

### GitHub: the `npm-release` environment

Repo **Settings → Environments → New environment**, name it `npm-release`, then:

- **Required reviewers:** add yourself (the maintainer). The publish job waits for your approval.
- **Deployment branches and tags:** choose "Selected branches and tags", add a rule of type
  **Tag** with the pattern `v*.*.*`, and add no branch rules. Only release tags can then deploy
  to this environment.

Create it before the first tag push. If the workflow runs first, GitHub creates the environment
on its own, without protection rules.

### npm: a Trusted Publisher for each package

On npmjs.com, for **each** of `remicache`, `remicache-verifier` and `remicache-bench`: package
**Settings → Trusted Publisher → GitHub Actions**, then enter:

| field             | value                                                         |
| ----------------- | ------------------------------------------------------------- |
| Organization/user | `JaswanthRemiel`                                              |
| Repository        | `remicache`                                                   |
| Workflow filename | `release.yml` (the file name only, not the path)              |
| Environment name  | `npm-release`                                                 |
| Allowed actions   | make sure **npm publish** is ticked, not only "stage publish" |

npm matches these exactly, so a typo shows up only as a failed publish. npm's docs say a newly
created configuration expires if no publish succeeds with it within 2 days. If the next release
is further away than that, set it up just before that release.

When one release has gone through the workflow, consider setting each package's
**Publishing access** to "Require two-factor authentication and disallow tokens". Trusted
publishing keeps working with that setting.

### v0.1.0's GitHub release

The packages are already on npm, so pushing the `v0.1.0` tag after the setup above only
creates the GitHub release: the workflow runs every check, then skips all three packages as
already published.

```sh
git tag v0.1.0 && git push origin v0.1.0     # approve the publish job when GitHub asks
gh release edit v0.1.0 --notes-file docs/release-notes-v0.1.0.md   # optional: the longer notes
```

## 3. Future releases

1. Bump `version` in `packages/remicache`, `packages/remicache-verifier` and
   `packages/remicache-bench` `package.json` to the same new version.
2. Add a `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`. It becomes the GitHub release
   notes.
3. Commit, push to `main` and wait for CI to pass.
4. Tag and push the tag: `git tag vX.Y.Z && git push origin vX.Y.Z`.
5. The `verify` job runs with read-only permissions:
   - checks that the tagged commit is on `main` (an ancestor of `origin/main`), so push `main`
     before the tag;
   - checks that the tag matches all three versions and that CHANGELOG.md has the section;
   - runs a frozen install, lint, typecheck, test and build;
   - packs the three tarballs;
   - checks that the tarballs contain no test files, no `.cache` and no `workspace:` versions,
     and that `remicache` has zero dependencies.
6. Approve the `publish` job in the Actions tab. It publishes the verified tarballs in order,
   skipping any version already on npm, then creates the GitHub release.

If the publish job fails part way through, rerun it. Packages that were already published are
skipped.

## Why the workflow publishes with `npm`, not `pnpm`

npm's trusted-publishing docs cover the npm CLI (11.5.1 or later; if the runner's npm is older, the workflow installs exactly npm 11.19.0). They don't mention pnpm. So
the workflow packs with `pnpm pack`, which resolves `workspace:` versions, checks the tarballs,
and publishes those same files with `npm publish <tarball>`. The bytes that were checked are the
bytes that get published. npm adds provenance automatically, but only when the repo and the
package are public. While the repo is private, publishing works but has no provenance.
