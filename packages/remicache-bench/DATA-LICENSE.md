# Licence of the bundled dataset

The files under `data/` in this package are the **RemiCache dataset v0.1**:

- `data/build/v0.1/` (`dev.jsonl`, `test.jsonl`, `manifest.json`): the frozen dataset (git tag
  `dataset-v0.1`);
- `data/crowded/v0.1/` (`hard-dev.jsonl`, `hard-test.jsonl`): the crowded-cache hard distractors,
  derived from the dataset's own seed templates.

**Attribution:** RemiCache dataset v0.1 © 2026 Jaswanth,
https://github.com/JaswanthRemiel/remicache, licensed under the Creative Commons Attribution 4.0
International licence (**CC BY 4.0**), https://creativecommons.org/licenses/by/4.0/.

The files are copied unmodified from `datasets/build/v0.1/` and `datasets/crowded/v0.1/` in the
repository. How the data was made, its provenance (AI-written pairs, two blind audit rounds) and its
limitations are in `datasets/DATASHEET.md` there. Third-party licences are in
`datasets/LICENSES.md`.

The everyday distractors used in crowded-cache mode (from Dolly 15k, CC BY-SA 3.0, and oasst1,
Apache-2.0) are **not** included. Clone the repository and run `pnpm dataset:crowded easy` to build
them locally from pinned downloads.

The code in this package is under the MIT licence (`LICENSE`).
