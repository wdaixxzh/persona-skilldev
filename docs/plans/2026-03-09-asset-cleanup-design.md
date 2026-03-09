# Asset Cleanup Design

## Goal

Add a dedicated cleanup layer that removes obvious web noise, stitched fragments, and malformed draft phrasing from persona assets before they are consumed by the compiler.

## Scope

Version one does not add a new command.

Instead, cleanup is folded into the heuristic refinement path so that both:

- `refine`
- `refine --from-verification`

benefit from the same cleanup logic.

## Responsibilities

The cleanup layer does three things:

1. remove hard junk
2. compress section synthesis into shorter, more persona-like statements
3. keep evidence bounded and readable

It does not perform source verification, and it does not try to regenerate the whole asset from scratch.

## Implementation Shape

Add `core/cleaner.js` as a shared module.

The module provides:

- synthesis cleanup
- evidence cleanup
- light compiled excerpt cleanup

`refine` stays the workflow entry point, but the cleanup rules live in one reusable place.

## Rules

Remove:

- wiki edit fragments
- raw URL debris
- navigation leftovers
- obvious stitched source tails
- repeated boilerplate synthesis frames

Compress:

- keep 1 short synthesis paragraph per section
- keep 2-3 evidence items per section
- prefer explicit assertions over headlines or page titles

Fallback:

- if a section becomes too thin after cleanup, return a provisional sentence instead of preserving junk

## Success Criteria

- noisy assets like `library` and `biography` lose page-fragment artifacts
- `compile` consumes cleaner inputs after a heuristic refine pass
- the resulting prompt is shorter and less visibly stitched together

## Known Boundary

If upstream source text is itself encoding-damaged or very low quality, cleanup may correctly downgrade a section to a provisional sentence rather than pretending to recover a strong persona reading.
