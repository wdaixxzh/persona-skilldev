# Persona Verify Design

Date: 2026-03-09

## Goal

Add a read-only `verify` stage that audits persona assets after `extract` and `refine`, without rewriting the assets. The purpose is not to decide absolute truth, but to classify how well each claim is supported by the current source set.

Target workflow:

`extract -> refine -> verify -> validate -> compile`

First version constraints:

- `verify` must not rewrite markdown assets
- `verify` must not block `compile`
- `verify` must update machine-readable state in `manifest.json`
- `verify` must emit both JSON and human-readable reports

## Why This Stage Exists

The current system can already generate and tighten persona drafts, but it still lacks a stable way to distinguish:

- source-backed persona judgments
- reasonable synthesis
- weak overreach
- model-only assumptions

Without this layer, draft quality improves, but trust remains implicit. `verify` makes trust explicit.

## Command Surface

Add a new CLI command:

```powershell
node tools/persona-cli/src/cli.js verify <persona> --asset default --json
```

Supported first-pass flags:

- `--asset default|all|values_and_tradeoffs,logic_patterns`
- `--json`

Default scope:

- `values_and_tradeoffs`
- `logic_patterns`

This keeps the first version focused on the highest-risk assets: the files most likely to contain strong-sounding but weakly supported personality conclusions.

## Data Inputs

`verify` reads:

- `manifest.json`
- selected persona asset markdown files
- `sources/research.json`

It reuses the existing asset markdown structure:

- section synthesis
- evidence bullets
- source map

It also reuses the existing asset document parser so verification remains aligned with current file structure instead of inventing a parallel format.

## Verification Unit

Verification should be section-led and claim-aware.

Rationale:

- section-only is too coarse
- sentence-only is too brittle
- persona assets are synthetic writing, not citation-heavy prose

Therefore the unit is:

1. take one section
2. derive 1-3 core claims from its synthesis
3. score each claim against evidence and source map

This keeps the process strict enough to be useful and loose enough to respect persona-style compression.

## Claim Status Model

Each claim gets one of these statuses:

- `source_backed`
- `source_consistent`
- `weakly_supported`
- `unsupported`
- `model_only`

Definitions:

- `source_backed`: directly supported by evidence or source map
- `source_consistent`: not directly quoted, but clearly supported by multiple available sources
- `weakly_supported`: mostly supported by second-hand interpretation or thin evidence
- `unsupported`: current source set does not justify the claim
- `model_only`: no external source set exists; the claim comes from model-first drafting only

The system should judge support strength, not metaphysical truth.

## Outputs

Write outputs under:

```text
personas/<slug>/
  verification/
    verification.json
    verification.md
```

`verification.json` is for CLI, skills, automation, and future UI.

`verification.md` is for human review and should summarize:

- verified assets
- strongest supported claims
- weak claims
- unsupported claims
- next actions

## Manifest Updates

Add a new `verification` block to `manifest.json`:

```json
{
  "verification": {
    "overallStatus": "partial",
    "verifiedAssets": ["values_and_tradeoffs", "logic_patterns"],
    "weakClaims": 3,
    "unsupportedClaims": 1,
    "lastVerifiedAt": "..."
  }
}
```

This state is informational in v1. It should not change compile eligibility by itself.

`manifest.nextActions` should also be refreshed with guidance such as:

- refine weak sections
- collect sources with `extract --strategy hybrid --resume`
- re-run verify after source updates

## Verification Logic

The verifier should prioritize three questions:

1. Can the claim be mapped to real source ids?
2. Are those sources primary or strongly relevant secondary sources?
3. Does the claim say more than the sources justify?

Core rule:

Allow synthesis, but do not allow unbounded amplification.

Examples:

- "He repeatedly elevates scientific taste as a selection criterion" can be `source_backed` or `source_consistent`
- "He always prefers taste above every other value in every conflict" is likely `weakly_supported` or `unsupported`

## Model-First Handling

For `model-first` personas without search verification:

- claims default to `model_only`
- they are not treated as wrong
- they are treated as not externally verified yet

If the user later runs:

```powershell
node tools/persona-cli/src/cli.js extract "<name>" --strategy hybrid --resume
```

then `verify` can promote some of those claims into source-backed categories.

## Error Handling

First version should fail soft where possible.

Cases:

- missing `manifest.json`: hard error
- missing selected asset file: warning + skip asset
- missing `research.json`: continue and classify model-first assets as `model_only`
- malformed source map: continue with warning and reduce confidence
- empty sections: report as unverifiable rather than crashing

The verifier should prefer explicit incompleteness over silent optimism.

## Testing

Minimum coverage:

1. CLI tests
   - `verify --json`
   - invalid asset selector
   - missing manifest

2. parser and classification tests
   - source-backed claim
   - weakly-supported claim
   - unsupported claim
   - model-only claim

3. integration tests
   - run verify on a search-backed persona
   - run verify on a model-first persona
   - ensure compile still works after verify

## Non-Goals For V1

- no automatic asset rewriting
- no human approval workflow
- no hard compile gate
- no full truth arbitration against the open web

These belong to later stages after the reporting layer is stable.

## Recommended Follow-Up

After `verify`, the next valuable step is a promoted review flow:

- `verify` identifies weak claims
- `refine` or a later `canonize` stage resolves them
- compiler can then prefer verified sections when generating long-lived prompts
