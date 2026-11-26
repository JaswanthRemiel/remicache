# Datasheet: RemiCache Bench dataset v0.1

Status: **frozen** (2026-11-27), git tag `dataset-v0.1`. Both blind audit rounds are done and all
freeform drafts are reviewed (39 approved, 1 deleted). v0.1 has no human-written pairs (see
Composition). Any change to the data from here on is a new version.

**Frozen build** (`datasets/build/v0.1/`, 630 pairs):

| file            | pairs | sha256                                                             |
| --------------- | ----: | ------------------------------------------------------------------ |
| `manifest.json` |     – | `5f99c6b7de6b853268f8e8faf54dfe2bffbc41a90524e9a7110c7a4c47245461` |
| `dev.jsonl`     |   301 | `1efe2512aea21a04c2971d5be0b1051621e576eba0f4aad90358050cf01ed572` |
| `test.jsonl`    |   329 | `82cad9c4316f88f5f3ba2901de6c7e25715fa2a1f4f6adcf275e33916508d109` |

`pnpm dataset:build` reproduces these bytes, and `pnpm dataset:validate` checks the two data files
against the manifest. Benchmark results record the dataset sha256 they ran on.

## Purpose

Pairs of LLM requests (A = already cached, B = new) with a label saying whether serving A's
cached answer for B is correct (`reuse`) or wrong (`reject`). Used to measure false hits and
true hits of semantic caches, and of the RemiCache checker.

## Composition

Counts from `pnpm dataset:validate` on the frozen build (630 pairs). The category rows include
freeform pairs; the "freeform (all)" row breaks them out.

| category       | dev reuse | dev reject | test reuse | test reject |
| -------------- | --------: | ---------: | ---------: | ----------: |
| paraphrase     |        19 |          0 |         20 |           0 |
| number         |        35 |         35 |         30 |          34 |
| unit           |         7 |          8 |         13 |          19 |
| negation       |         8 |         13 |          6 |          12 |
| entity         |         7 |         29 |          8 |          36 |
| direction      |         8 |         16 |          9 |          10 |
| comparative    |         5 |         13 |         12 |          16 |
| temporal       |        10 |         12 |          9 |          20 |
| quantifier     |         6 |         12 |         10 |          13 |
| target_format  |        10 |         19 |          4 |          10 |
| context        |         5 |         10 |          6 |          13 |
| params         |         6 |          8 |          8 |          11 |
| freeform (all) |         6 |         11 |         17 |          24 |
| **total**      |       126 |        175 |        135 |         194 |

By source (who wrote the pair):

| source             | dev reuse | dev reject | test reuse | test reject | total |
| ------------------ | --------: | ---------: | ---------: | ----------: | ----: |
| templated          |       120 |        164 |        118 |         170 |   572 |
| Claude Code drafts |         5 |          6 |         10 |          18 |    39 |
| claude.ai drafts   |         1 |          5 |          7 |           6 |    19 |
| human-written      |         0 |          0 |          0 |           0 |     0 |

**Human-written pairs: 0 in v0.1** (the maintainer chose to skip them for this version). Every pair
in v0.1 was written by an AI assistant: templated seeds and Claude Code drafts by Claude in Claude Code,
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
   - each alternative (`50`, `EUR`) gives a `reject` pair against the base text. An alternative
     marked `>` is one the base's answer also covers, so its label depends on direction: `reuse`
     when the base side is cached, `reject` the other way. It's used once, in `code-list-dedupe`:
     an order-preserving answer is still correct for "remove duplicates without keeping the
     order", but not the reverse;
   - each `=` synonym (`five`, `US dollars`) gives a `reuse` pair;
   - whole-sentence `variants` add paraphrases (`reuse`) and direction swaps (`reject`, or `reuse`
     when the order doesn't matter, as in "distance from A to B");
   - about a quarter of seeds also get one `params` pair (rules below).

   **`params` pairs: what counts as the same request.** The final message is identical; something
   else in the request changes.
   - **Model change: `reject`.** This is a benchmark definition, and it matches how every tested
     cache keys requests (all of them include the model). A user who picks a model expects that
     model's answer, so serving an answer generated by another model is counted as a false hit,
     even when the question is the same. The auditor disagreed on all 6 model pairs across both
     audit rounds (answered reuse every time); the definition was kept deliberately.
   - **System prompt that changes the output** (answer in French, answer in one short sentence):
     `reject`, with one direction-dependent exception. A cached one-sentence answer is still a
     correct answer to a request with the default prompt, so _one-sentence cached → default new_ is
     `reuse`. The reverse (_default cached → one-sentence new_) stays `reject`, and so do both
     directions of the French prompt.
   - **Tools: `reject`, and only where the tool fits the question** (`convert_currency` on the USD
     conversion seed, a weather/climate tool on the weather seed). With a relevant tool the model may
     answer with a tool call instead of text, so adding or removing it changes the right response.
   - **Change of form only: `reuse`.** A trailing newline in the system prompt, or an explicit
     default `top_p: 1`.
   - **Temperature-only changes are not in v0.1.** Whether a sampled answer may be served for a
     deterministic request (or the reverse) is a policy choice, not a meaning question. The RemiCache
     policy gate handles temperature, so it isn't measured as a label here.

   Labels are correct by construction: each value was chosen to keep or change the meaning.
   The orientation (which side is A) is randomized with a fixed seed.

2. **Context** (`origin: template`, category `context`). `seeds/context.json` gives a follow-up
   message ("What about the second one?") after different earlier conversations (`reject`).
   Histories marked `same_as` are equivalent rewordings (`reuse`), and paraphrased follow-ups after
   the same history are also `reuse`.
3. **Freeform** (`origin: freeform`). Pairs written one at a time, not from templates: messy
   wording, typos, mixed changes, oddly written numbers, implicit negation. `freeform/drafts.json`
   holds 40 drafts (`source: generated:llm`) written in Claude Code, 39 kept (deleted ones stay in the file
   as `review: deleted` split placeholders and aren't built);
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
for the context pair `ca12`. The maintainer ran the blind audit below. No paid LLM API was used.

**Who reviewed the drafts.** Review decisions (approve, relabel, edit or delete) were made by:

| drafts                                        | reviewed by                                                                                   |
| --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Claude Code drafts, batch 1 (`d01`–`d10`)     | the maintainer (author-reviewed)                                                              |
| Claude Code drafts, batches 2–4 (`d11`–`d40`) | Claude in claude.ai, at the maintainer's request (AI-reviewed, not by the maintainer)         |
| claude.ai drafts (`ca01`–`ca20`)              | Claude in claude.ai (AI-written and AI-reviewed: the approval message was also drafted there) |

So of the 58 freeform pairs in v0.1, only `d01`–`d10` (9 pairs after one deletion) were reviewed
by the author; the rest were both written and reviewed by an AI assistant. Only the blind audits
check labels independently of their author, and only on a sample.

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
- **Blind audit** (`pnpm dataset:audit --round N`). A frozen sample stratified by category ×
  label is shown without labels, with every request field (system prompt, model, params, tools,
  earlier conversation). The auditor answers reuse, reject or skip (unsure). `--report` writes the
  agreement rate (95% Wilson CI), per-group rates, skips and every disagreement, including what
  differs between A and B besides the final message. Agreement is scored against the labels as
  they were when audited: `audit/<round>-sample-pairs.json` snapshots the sampled pairs.
- **Frozen samples.** `audit/<round>-sample.json` records the sample key, build seed, the sha256 of
  the build files it was drawn from, and the pair IDs in presentation order. `--draw` refuses to
  overwrite it. Samples exclude `source: handwritten` pairs (none exist in v0.1).

### Audit round 1 (300 pairs, maintainer, blind)

Files: `audit/v0.1-sample.json`, `audit/v0.1.jsonl`, `audit/v0.1-report.md`. Drawn before the
claude.ai drafts were added, so it contains none of them.

| subset                                       | agreement           | 95% Wilson CI |
| -------------------------------------------- | ------------------- | ------------- |
| all 300 (first pass, as answered)            | 254/300 = **84.7%** | 80.2–88.3%    |
| without the 6 pairs later removed or changed | 253/294 = 86.1%     | 81.6–89.6%    |
| without `params` pairs                       | 243/275 = 88.4%     | 84.0–91.6%    |
| without both                                 | 243/274 = 88.7%     | 84.4–91.9%    |

- No skips. By label: reject 74.0% (108/146), reuse 94.8% (146/154). Lowest category: `params`,
  44.0% (11/25); all other categories 80.8–100%.
- **Answering reuse on reject pairs.** 38 of the 46 disagreements are reject pairs answered reuse.
  Round 1 used `r` = reuse and `j` = reject, which is easy to misread, and these flips were first
  put down to key slips. Round 2 used unambiguous keys (`1` / `2`) and showed the same tendency
  (16 of 17 disagreements, reject agreement 75.0% vs 74.0%), so **the key-slip explanation isn't
  supported**: the auditor consistently drew the "close enough to reuse" line more loosely than the
  labels on some reject pairs. The labels were kept (they were reviewed pair by pair), and both
  rounds' agreement is reported as answered; pairs were not re-answered after the labels were
  seen.
- **Label and template fixes from round 1** (`docs/DECISIONS.md`, 2026-11-26). These removed or
  changed 6 audited pairs:
  - `negation-reject-869c421df1` (does checking my credit score lower it / not lower it): removed
    as ambiguous (same facts, opposite yes/no).
  - `params-reject-1e83aa6b49` (one-sentence prompt cached → default new): relabeled `reuse`
    (now `params-reuse-1e83aa6b49`).
  - `params-reject-f6948258a1`: removed (temperature-only change).
  - `params-reject-29a1e14bdd`, `params-reject-4b31fbe878`, `params-reject-aa2cbfef74`: removed (the
    tool was unrelated to the question).

  The same fixes also removed 8 unaudited pairs (5 temperature-only, 3 irrelevant-tool; 13
  removed in total), relabeled 1 more one-sentence pair (now `params-reuse-6b7a01d495`) and added
  2 relevant-tool pairs. All other pairs are byte-identical to the previous build.

### Audit round 2 (100 pairs, maintainer, blind)

Files: `audit/v0.1-audit2-sample.json`, `audit/v0.1-audit2-sample-pairs.json`,
`audit/v0.1-audit2.jsonl`, `audit/v0.1-audit2-report.md`. Drawn after the round-1 template fixes,
stratified the same way (key `audit2`), excluding every round-1 pair by ID and by content. Keys
`1` = reuse, `2` = reject.

| subset                             | agreement          | 95% Wilson CI |
| ---------------------------------- | ------------------ | ------------- |
| all 100 (as answered)              | 83/100 = **83.0%** | 74.5–89.1%    |
| without the 1 pair later relabeled | 83/99 = 83.8%      | 75.3–89.8%    |
| without `params` pairs             | 82/93 = 88.2%      | 80.0–93.3%    |
| without both                       | 82/92 = 89.1%      | 81.1–94.0%    |

- No skips. By label: reject 75.0% (48/64), reuse 97.2% (35/36). By origin: template 82.1%
  (78/95), freeform 100% (5/5). Lowest categories: `params` 14.3% (1/7), number 66.7% (8/12),
  target_format 71.4% (5/7), comparative 77.8% (7/9); context, direction, paraphrase, temporal and
  unit 100%.
- Of the 17 disagreements:
  - 1 led to a fix. `negation-reject-713e960979` (remove duplicates while keeping → without
    keeping the order) is relabeled `reuse` in that direction (now `negation-reuse-713e960979`),
    via the `>` marker above. No other seed has this direction-dependence.
  - 5 conflict with recorded definitions and were kept: 3 default prompt cached → "one short
    sentence" new (`reject`) and 2 model changes (`reject`).
  - 11 labels were reviewed and stand.

**Both rounds compared.** As answered: 84.7% (round 1, n = 300) and 83.0% (round 2, n = 100), with
overlapping intervals. Without `params`: 88.4% and 88.2%. Reject-pair agreement is 74–75% in both,
reuse-pair agreement 95–97%.

## Known limitations

- **One auditor.** The labels were audited by one person, the dataset author, in two blind rounds.
  An independent second auditor is planned for v0.2.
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
