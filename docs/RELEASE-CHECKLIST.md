# Pre-release checklist (v0.1)

What was checked before release, how, and the result. Rerun the scans on the final commit before
publishing.

## Done

| check                                            | how                                                                                                                                                          | result (2026-12-06)                                                                                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No secrets in git history                        | `gitleaks git . --redact` (gitleaks 8.30.1, Homebrew), all branches                                                                                          | No leaks found. Rerun on the release commit.                                                                                                                                      |
| No secret-like files ever committed              | every path in `git log --all --name-only`, matched against `.env`, `secret`, `credential`, `private`, `notes.md`, `.pem`, `.key`, `id_rsa`, `settings.local` | None                                                                                                                                                                              |
| SPEC.md and private notes never committed        | the same path list                                                                                                                                           | SPEC.md never appears; no private notes                                                                                                                                           |
| Ignore rules                                     | `.gitignore`                                                                                                                                                 | SPEC.md, `.cache/`, `external/`, `datasets/raw/downloads/`, adapter `.venv/` and (new) `.env`, `.env.*` are ignored                                                               |
| No local paths or machine names in tracked files | `git grep /Users/…`; result-file `environment` fields                                                                                                        | No local paths. Result files record only commit, dirty flag, Node, platform, arch and package versions.                                                                           |
| Author identity                                  | the maintainer checked the commit author name and email                                                                                                      | Already public; no history rewrite needed                                                                                                                                         |
| README numbers                                   | every figure checked against `results/report-test.md` and `results/report-crowded-test.md` (and DECISIONS.md for x86 latency)                                | Consistent                                                                                                                                                                        |
| Docs consistent with the final reports           | METHODOLOGY status line and limitations, STATUS.md, DATASHEET.md, LICENSES.md                                                                                | METHODOLOGY updated (status line points to the final reports; the crowded-cache limitation refers to the pre-registered classification). DATASHEET and LICENSES needed no change. |
| Package rename                                   | `git grep @remicache/verifier`                                                                                                                               | Only in saved `results/*.json` run records, which are left unchanged on purpose (DECISIONS.md, M7)                                                                                |
| Licences                                         | `LICENSE` (MIT), `datasets/LICENSES.md`                                                                                                                      | Present. Each package gets its own LICENSE file in the packaging step.                                                                                                            |

## Before publishing

- [x] Rerun gitleaks on the release commit (2026-12-06, gitleaks 8.30.1, at c9fdab7):
      `gitleaks git . --redact`, all branches, 81 commits: **no leaks found**. A scan of the whole
      folder (`gitleaks dir .`) also flagged 2 files that are gitignored and never committed: a
      local OmniRoute probe `.env` under `external/`, and a false positive inside the verifier's
      ONNX model under `.cache/`. Neither is in git or in a tarball. The commit that records
      this result changes only this checklist.
- [x] Packages (`remicache`, `remicache-verifier`, `remicache-bench`) at 0.1.0: tarball contents
      checked, dry-run publish clean, clean-folder installs tested (DECISIONS.md, 2026-12-06).
- [x] Publish in order `remicache`, `remicache-verifier`, `remicache-bench` (from a clean tree,
      `pnpm publish` in each package, logged in as the maintainer; exact commands in
      `docs/RELEASING.md`). Done by the maintainer: all three at 0.1.0 on npm (checked with
      `npm view`, 2026-12-06).
- [ ] One-time setup after v0.1.0: the `npm-release` environment with the maintainer as required
      reviewer, then a Trusted Publisher on npm for each package (`docs/RELEASING.md`).
- [x] The maintainer's review of the 7 hand-judged crowded-cache wrong-entry hits recorded in
      `results/report-crowded-test.md` (2026-12-06: agreed with all 7).
- [x] Charts checked in light and dark mode; end labels fixed so none sits on a line.
- [x] `remicache-bench` ships `DATA-LICENSE.md` (CC BY 4.0 notice and attribution for the
      bundled dataset) next to the MIT `LICENSE`; both are in the tarball.
- [x] `CHANGELOG.md`, release notes (`docs/release-notes-v0.1.0.md`), release workflow
      (`.github/workflows/release.yml`) and `docs/RELEASING.md` added. The workflow has not run.
- [x] The maintainer approves the real publish (from the maintainer's npm account).
- [ ] The maintainer decides on repo visibility. This checklist doesn't change it.
