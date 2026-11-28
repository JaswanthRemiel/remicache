# Licenses: datasets, models and tools

Checked on 2026-11-25. "Verified" means the license text was read from the primary source
(the repository's LICENSE file or the model/dataset card metadata on the hub). Anything not
verified is marked so and treated as **not redistributable** until checked.

## This project

| Part                                                                                | License              |
| ----------------------------------------------------------------------------------- | -------------------- |
| Code (all packages, adapters, scripts)                                              | MIT (see `/LICENSE`) |
| Dataset files we author (seeds, generated and handwritten pairs, `datasets/build/`) | CC-BY-4.0            |

## Candidate datasets

None of these are used in dataset v0.1 (handwritten and rule-generated pairs only). They are
candidates for v0.2.

| Source                                    | License                                                                 | Verified?                                                                | Redistribute?            | Notes                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------- |
| PAWS-Wiki (google-research-datasets/paws) | "May be freely used for any purpose"; attribution to Google appreciated | Yes, repo `LICENSE`                                                      | Yes                      | Repo archived (2022). Wikipedia sentences, not app prompts.                                        |
| PAWS-QQP                                  | Bound by QQP's terms                                                    | Yes, PAWS README says it can't be redistributed because of QQP's license | **No**                   | Would need a download + rebuild script.                                                            |
| Quora Question Pairs (QQP)                | Quora's release terms                                                   | **No**: the release page is behind a Cloudflare challenge                | **No** (per PAWS README) | Contamination: `all-MiniLM-L6-v2` and `cross-encoder/quora-distilroberta-base` were trained on it. |
| MRPC                                      | Microsoft Research license                                              | **No**: the download page returned no readable text                      | **No** until verified    | GLUE's card says to see the original licenses.                                                     |
| STS-B                                     | Mixed; derived from SemEval sources                                     | **No**: the source page returned no readable text                        | **No** until verified    | Contamination: `cross-encoder/stsb-*` were trained on it.                                          |

## Candidate models (Transformers.js / ONNX)

| Model                                    | License                               | Verified?    | Known training data relevant to contamination                 |
| ---------------------------------------- | ------------------------------------- | ------------ | ------------------------------------------------------------- |
| `sentence-transformers/all-MiniLM-L6-v2` | Apache-2.0                            | Yes, HF card | Includes `embedding-data/QQP` (and ~20 other sets)            |
| `Xenova/all-MiniLM-L6-v2` (ONNX port)    | Apache-2.0                            | Yes, HF card | Same as above                                                 |
| `BAAI/bge-small-en-v1.5`                 | MIT                                   | Yes, HF card | Not listed in card metadata; check paper before use           |
| `Xenova/bge-small-en-v1.5` (ONNX port)   | Not stated on card; base model is MIT | Partly       | Same as base                                                  |
| `cross-encoder/quora-distilroberta-base` | Apache-2.0                            | Yes, HF card | `quora-duplicates` (QQP): if used, QQP can never be in `test` |
| `cross-encoder/stsb-distilroberta-base`  | Apache-2.0                            | Yes, HF card | STS-B                                                         |
| `cross-encoder/stsb-TinyBERT-L4`         | Apache-2.0                            | Yes, HF card | STS-B                                                         |

| `GPTCache/paraphrase-albert-onnx` (used by GPTCache's `Onnx()` default, M3) | MIT | Yes, HF card tags | ONNX export of `sentence-transformers/paraphrase-albert-small-v2` |

ONNX availability of the cross-encoders is not yet checked (needed in M5).

## Systems under test

| Tool                                      | License                                              | Verified?                       | Version candidate (to pin in M3)                       | Notes                                                                                                                                                                                                                                             |
| ----------------------------------------- | ---------------------------------------------------- | ------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GPTCache (`zilliztech/GPTCache`)          | MIT                                                  | Yes, repo `LICENSE`             | **Pinned: PyPI `0.1.44`** (latest release, 2024-08-01) | The PyPI release is the primary version because that's what users install. A latest-commit run, if done, is labeled separately.                                                                                                                   |
| LiteLLM (`BerriAI/litellm`)               | MIT, except `litellm/enterprise/` (separate license) | Yes, repo `LICENSE`             | `v1.110.3` (2026-11-24)                                | Use only the MIT-licensed semantic cache, nothing under `enterprise/`. `litellm[proxy]` isn't installed (it pulls in `litellm-enterprise`). Local-only extras: fastapi (MIT), orjson (MPL-2.0 AND (Apache-2.0 OR MIT)), soundfile (BSD-3-Clause). |
| OmniRoute (`cheaper-inference/OmniRoute`) | MIT                                                  | Yes, `LICENSE` at tag `v3.8.54` | `v3.8.54` (2026-11-17)                                 | Canonical repo: `diegosouzapw/OmniRoute` redirects to `cheaper-inference/OmniRoute` via the GitHub API (repo transferred).                                                                                                                        |

## Data shipped in the `remicache` package

| Source                                                                                          | License                                                                                                                 | Verified?                                         | Redistribute?                                                      | Notes                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| English Speller Database (ESDB, formerly SCOWL), `en-wl/wordlist` branch `v2`, commit `1e5b7d3` | MIT-like (Kevin Atkinson): use, copy, modify, distribute and sell, provided the copyright and permission notice is kept | Yes, repo `Copyright` file (checked 2026-11-29)   | Yes, with the notice (`packages/remicache/data/WORDS-LICENSE.txt`) | Used as the common-English word list for the entity guard: lowercase alphabetic entries only, US and British spellings (`A,B,Z`), variant level 2, size 50 (chosen over 35 on dev, see DECISIONS.md). Per the `Copyright` file, the extra UKACD notice applies only to lists larger than size 80, and the AU notice only to Australian spellings; neither is used. |
| `fast-check` (devDependency, tests only)                                                        | MIT                                                                                                                     | Checked on install (`package.json` license field) | Not shipped                                                        | Property-based tests for number and unit parsing.                                                                                                                                                                                                                                                                                                                  |
