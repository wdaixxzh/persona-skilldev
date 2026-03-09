# Verification-Guided Refine Design

## Goal

Add a safer second refinement pass that consumes `verification/verification.json` and rewrites only the parts of a persona draft that still carry weak support. The intent is to preserve stable sections while letting `verify` drive the next cleanup step.

Target workflow:

`extract -> refine -> verify -> targeted refine -> validate -> compile`

## Why This Layer Exists

The first `refine` pass is broad. It can tighten noisy drafts, but it still treats the selected asset as a whole. After `verify`, the system knows something more precise: which sections and claims are still weak, unsupported, or only model-backed.

Instead of running another blind cleanup across the whole asset, the CLI should support a narrower pass that:

- reads verification output
- selects only sections with flagged claims
- preserves already stable sections verbatim
- rewrites the weak section with either heuristic or LLM cleanup

This makes the second pass safer and more traceable.

## Command Shape

The existing `refine` command grows two new flags:

```powershell
node tools/persona-cli/src/cli.js refine <persona> --from-verification
node tools/persona-cli/src/cli.js refine <persona> --from-verification --claim-status weakly_supported,unsupported
```

Behavior:

- `--from-verification` enables verification-guided selection.
- `--claim-status` controls which claim statuses count as rewrite targets.
- default target statuses are `weakly_supported,unsupported`.

If no verification report exists, the command should fail fast and ask the caller to run `verify` first.

## Data Flow

1. Read `manifest.json`.
2. Read the selected asset files.
3. Read `verification/verification.json`.
4. For each selected asset, collect section targets whose claims match the requested statuses.
5. Skip assets with no matching flagged sections.
6. Rewrite only the targeted sections.
7. Keep untargeted sections exactly as they are.
8. Save the asset, update refinement history, and rerun validation.

## Rewrite Rules

For heuristic refine:

- prefer strong claims from the verification report when rebuilding synthesis
- suppress the flagged weak claims from synthesis and evidence selection
- if evidence becomes too thin after suppression, return a provisional sentence rather than inventing a stronger claim

For LLM refine:

- pass only the targeted sections into the prompt
- include a "remove or soften" block for flagged claims
- include a "keep if stable" block for verified claims in the same section
- keep source ids bounded by the current source map

## Reporting

The command result should report:

- which assets were selected
- whether verification filtering was active
- which assets were skipped because no flagged sections matched
- how many targeted sections were refined

`manifest.refinementHistory` should also record:

- `fromVerification`
- `targetClaimStatuses`
- `targetSectionCount`
- `targetClaimCount`

## Validation

The expected regression checks are:

- `refine --from-verification` on a verified persona with one weak section only changes the targeted asset/section.
- Assets without matching flagged claims are skipped unchanged.
- If no matching flagged sections exist, refine becomes a no-op and returns a clear summary.
- `verify` after the targeted pass should improve or preserve claim support.
- `compile --force` should still work after the targeted pass.
