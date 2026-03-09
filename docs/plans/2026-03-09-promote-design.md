# Persona Promote Design

## Goal

Add a `promote` stage that upgrades a persona from working draft status into a long-lived reusable persona once its hard skeleton is stable and its verification report is strong enough.

Target workflow:

`extract -> refine -> verify -> targeted refine -> validate -> promote -> compile`

## Why Promote Exists

The current system can produce a persona that is traceable and verified, yet `validate` may still keep it in `draft` because the assets remain auto-synthesized working material. That leaves a gap between "good enough to reuse" and "still technically a draft."

`promote` closes that gap.

It does not rewrite content. It only upgrades trust state after checking whether the persona now deserves long-lived reuse.

## Command Shape

```powershell
node tools/persona-cli/src/cli.js promote <persona> --json
```

The command should:

1. load the manifest
2. run validation
3. inspect the latest verification state
4. decide whether the persona can be promoted
5. write a promotion record back into `manifest.json`

## Promotion Gates

The first version should require:

- all five asset files exist
- `library`, `values_and_tradeoffs`, and `logic_patterns` are not `missing`, `stub`, or `needs_research`
- `validation.skeletonStable === true`
- at least one compiler mode is not `blocked`
- at least one refinement pass exists
- the latest verification exists and is `verified`
- no `weakly_supported` or `unsupported` claims remain

This keeps the gate conservative enough for long-lived reuse.

## Manifest Changes

Add a `promotion` object:

- `status`
- `promotedAt`
- `lastEvaluatedAt`
- `promotedAssets`
- `verificationStatus`
- `validationSummary`
- `basis`
- `blockedBy`
- `summary`

Each asset also gains:

- `promotionStatus`
- `promotedAt`

This allows a persona to be promoted overall even when some supporting assets still remain below promotion threshold.

## Compile Behavior

`compile` should allow direct compilation when:

- the persona is already compilable, or
- the persona has been promoted

If neither is true, `--force` is still required.

This lets promotion become the formal bridge from "verified draft" to "trusted reusable persona."

## Failure Reporting

When promotion fails, report structured blockers such as:

- `missing_verification`
- `weak_claims_remaining`
- `unsupported_claims_remaining`
- `skeleton_not_stable`
- `core_asset_incomplete:<asset>`
- `no_refinement_history`

The command should return next actions so agents and future UI can route the user back into the correct repair step.
