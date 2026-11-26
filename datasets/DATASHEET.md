# Datasheet: RemiCache Bench dataset v0.1

Status: **draft**. The 40 Claude Code freeform drafts are pending review (the 19 claude.ai drafts
are approved),
the ~20 handwritten freeform pairs are not written yet, and the blind audit has not been run.
v0.1 is final when all three are done.

## Purpose

Pairs of LLM requests (A = already cached, B = new) with a label saying whether serving A's
cached answer for B is correct (`reuse`) or wrong (`reject`). Used to measure false hits and
true hits of semantic caches, and of the RemiCache checker.

## Composition

Counts from `pnpm dataset:validate` on the committed build (642 pairs). The category rows include
freeform pairs; the "freeform (all)" row breaks them out.

| category       | dev reuse | dev reject | test reuse | test reject |
| -------------- | --------: | ---------: | ---------: | ----------: |
| paraphrase     |        19 |          0 |         20 |           0 |
| number         |        35 |         35 |         30 |          34 |
| unit           |         7 |          8 |         13 |          19 |
| negation       |         8 |         14 |          5 |          13 |
| entity         |         7 |         29 |          8 |          37 |
| direction      |         8 |         16 |          9 |          10 |
| comparative    |         5 |         13 |         12 |          16 |
| temporal       |        10 |         12 |          9 |          20 |
| quantifier     |         6 |         12 |         10 |          13 |
| target_format  |        10 |         19 |          4 |          10 |
| context        |         5 |         10 |          6 |          13 |
| params         |         5 |         13 |          7 |          18 |
| freeform (all) |         6 |         11 |         17 |          25 |
| **total**      |       125 |        181 |        133 |         203 |

By source (who wrote the pair):

| source             | dev reuse | dev reject | test reuse | test reject | total |
| ------------------ | --------: | ---------: | ---------: | ----------: | ----: |
| templated          |       119 |        170 |        116 |         178 |   583 |
| Claude Code drafts |         5 |          6 |         10 |          19 |    40 |
| claude.ai drafts   |         1 |          5 |          7 |           6 |    19 |
| human-written      |         0 |          0 |          0 |           0 |     0 |

**Human-written pairs: currently 0**, until the maintainer adds theirs. Every pair in the dataset so
far was written by an AI assistant: templated seeds and Claude Code drafts by Claude in Claude Code,
claude.ai drafts by Claude in claude.ai.

- Domains: general, coding, finance, health_info, travel, support, shopping.
- English only, with Indian English usage (lakh/crore, ₹, Indian place names) by design.
- Every request uses system prompt `You are a helpful assistant.`, model `model-a` and
  `temperature: 0`, except where the `params` category changes them on purpose.
  Model names are neutral placeholders.

## How pairs are made

Three origins, recorded in the `origin` and `source` fields:

1. **Templated** (`origin: template`, `source: generated:rule`). Seed prompts in
   `seeds/templates/<domain>.json` mark the parts that can change, for example
   `Convert [[number:5|50|=five]] [[unit:USD|EUR|=US dollars]] to INR`:
   - each alternative (`50`, `EUR`) gives a `reject` pair against the base text;
   - each `=` synonym (`five`, `US dollars`) gives a `reuse` pair;
   - whole-sentence `variants` add paraphrases (`reuse`) and direction swaps (`reject`, or `reuse`
     when the order doesn't matter, as in "distance from A to B");
   - about a quarter of seeds also get one `params` pair: a different system prompt, model,
     temperature or tool set (`reject`), or a change of form only, such as a trailing newline in the
     system prompt or an explicit default `top_p: 1` (`reuse`).

   Labels are correct by construction: each value was chosen to keep or change the meaning.
   The orientation (which side is A) is randomized with a fixed seed.

2. **Context** (`origin: template`, category `context`). `seeds/context.json` gives a follow-up
   message ("What about the second one?") after different earlier conversations (`reject`).
   Histories marked `same_as` are equivalent rewordings (`reuse`), and paraphrased follow-ups after
   the same history are also `reuse`.
3. **Freeform** (`origin: freeform`). Pairs written one at a time, not from templates: messy
   wording, typos, mixed changes, oddly written numbers, implicit negation. `freeform/drafts.json`
   holds 40 drafts (`source: generated:llm`, `review: pending`) written in Claude Code;
   `freeform/drafts-claudeai.json` holds 19 drafts (`author: claude-ai-draft`, ids `ca01`–`ca20`
   without `ca05`, `source: generated:llm`, `review: approved`) drafted in claude.ai without access to the dataset
   files; `freeform/handwritten.json` is for the maintainer's own pairs (`source: handwritten`).
   A freeform pair can also be a `context` pair, with `a` and `b` given as message lists. Pairs
   with two changes use the main change as the category and record the second in `perturbation`
   and `notes`.

**Who wrote the seeds.** All template seeds, context seeds and the 40 Claude Code freeform drafts
in v0.1 were drafted by Claude (an AI assistant) in Claude Code, during development, with access to
the dataset files. The 19 claude.ai drafts (20 drafted, `ca05` dropped as a duplicate of template seed `code-git-undo`) were drafted by Claude in claude.ai without access to the
dataset files and converted to the schema in Claude Code, which also wrote the two short histories
for the context pair `ca12`. The maintainer reviews the freeform drafts and runs
the blind audit below. No paid LLM API was used.

## Splits

- Split by seed, stratified by domain, so no seed appears in both `dev` and `test`
  (checked by the validator).
- Templated and context seeds: about 50/50. Freeform pairs: about 25% dev, 75% test.
- Each freeform source is its own split stream (Claude Code drafts, claude.ai drafts, handwritten),
  so adding pairs from one source never moves pairs from another (checked by a test).
- **Near-duplicate inheritance.** A freeform pair whose pair-level similarity to an earlier pair is
  ≥ 0.90 takes that pair's split, overriding the freeform rule. "Earlier" means any templated pair, or
  a freeform pair before it in input order (Claude Code drafts, then claude.ai drafts, then
  handwritten), so new pairs never move existing ones. Pair-level similarity is the smaller of the
  two side similarities, in whichever orientation is higher. Each side is all message contents
  joined (no system prompt), embedded with pinned `Xenova/all-MiniLM-L6-v2`
  (revision `751bff3`, fp32). The overrides are listed in `manifest.json`; today only `ca01` →
  `dev` (similarity 0.931 to `code-quicksort`).
- `dev` is for all tuning and development. `test` is for final reporting only (see `docs/DECISIONS.md`).

## Quality control

- **Validator** (`pnpm dataset:validate`) checks:
  - every row matches the schema;
  - IDs are unique, A ≠ B, and no A/B pair appears twice (in either order);
  - no seed appears in both splits;
  - the files match the sha256 hashes in `manifest.json`;
  - **near-duplicates (fails):** no freeform pair has a pair-level similarity ≥ 0.90 to a pair in
    the other split;
  - **near-duplicates (warns):** freeform pairs without a pair-level match but with one side ≥ 0.90
    similar to a side of another pair are listed.
- **Reproducibility.** `pnpm dataset:build` rebuilds byte-identical files from the committed
  seeds. CI rebuilds the dataset and fails on any diff.
- **Blind audit** (`pnpm dataset:audit`). A sample of 300 pairs, stratified by category × label,
  is shown without labels. The auditor answers reuse, reject or skip (unsure). Answers are saved
  to `audit/v0.1.jsonl`. `pnpm dataset:audit --report` writes `audit/v0.1-report.md` with the
  agreement rate (95% Wilson CI), per-group rates, skips and every disagreement.
- **Frozen sample.** `audit/v0.1-sample.json` records the sample key, build seed, the sha256 of
  the build files it was drawn from, and the 300 pair IDs in presentation order. `--draw` refuses
  to overwrite it. The sample excludes `source: handwritten` pairs (the maintainer wrote those
  labels), and adding handwritten pairs changes neither the sample nor the splits of other pairs.
  The claude.ai drafts were added after the sample was frozen, so they aren't in it; the
  sample was not redrawn.
- **Agreement rate:** _not yet measured. The audit hasn't been run._

## Known limitations

- Small: per-category counts are too small for per-category claims. No per-category claims until v0.2.
- Reuse coverage is still uneven: direction, comparative and temporal now have 17–19 reuse pairs
  each, but unit, entity, negation and quantifier reuse pairs are concentrated in fewer seeds.
- Mostly single-turn. Multi-turn coverage is limited to the `context` category.
- Templated pairs change one slot at a time. Mixed changes appear only in freeform pairs.
- Seeds were drafted by an AI assistant and may share its phrasing habits. The freeform pairs and
  the maintainer's handwritten pairs exist partly to test whether guards generalize beyond them.
- Some questions are time-relative ("today", "this year"). The label concerns whether the two
  questions ask the same thing, not whether a stored answer is still fresh.

## Adding freeform pairs

Add objects to `freeform/handwritten.json`:

```json
{
  "id": "h01",
  "domain": "finance",
  "category": "number",
  "label": "reject",
  "a": "first request",
  "b": "second request",
  "author": "jaswanth",
  "review": "approved",
  "notes": "optional"
}
```

To approve a draft, set `"review": "approved"` in `freeform/drafts.json`, edit it, or delete it.
Then run `pnpm dataset:build`.

## License

Dataset files are CC-BY-4.0; code is MIT. See `LICENSES.md`.
