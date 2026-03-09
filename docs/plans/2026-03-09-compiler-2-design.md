# Compiler 2.0 Design

## Goal

Upgrade the compiler so it no longer treats every persona asset as equal prompt material. The new compiler should read promotion and verification state, then layer assets into `core`, `support`, and `texture`.

Target outcome:

- promoted skeleton assets become the primary source of constraint
- unpromoted assets remain usable, but only as support or texture
- prompt output becomes shorter, harder, and more stable

## Layering Model

Each asset is classified into one of three layers before prompt assembly:

- `core`
  - promoted assets
  - or strongly trusted mode-priority assets
- `support`
  - useful but not fully trusted assets
  - explanatory and contextual material
- `texture`
  - soft tissue and lower-trust material
  - style, attention, emotional tone

The key rule is:

`texture` must never overrule `core`.

## Inputs To Layering

The compiler should score each asset using:

- mode priority
- promotion status
- overall verification status
- asset role (`skeleton`, `hybrid`, `soft_tissue`)
- completeness

This lets the compiler stay adaptive without claim-level logic in version one.

## Prompt Structure

The generated prompt should be split into:

1. `Core Persona Constraints`
2. `Mode Activation`
3. `Supporting Interpretation`
4. `Texture Guardrails`

This keeps the hard skeleton in front and demotes stylistic material into a bounded role.

## Output Metadata

The JSON prompt artifact should record:

- `coreAssets`
- `supportAssets`
- `textureAssets`
- `skippedAssets`
- current promotion status
- current verification status

This makes compilation traceable and debuggable.

## Guardrails

- if no asset qualifies for `core`, block compile unless `--force`
- if the persona is not promoted, emit a provisional warning
- if promotion is strong but verification is stale or degraded, emit a warning

## First Version Scope

Version one is asset-level and section-level only.

It does not:

- filter individual claims inside a section
- regenerate prompt text with an LLM
- add a new command surface

The value comes from using the trust state that already exists.
