# persona-skill

Shared Node.js CLI and skill wrappers for building persona assets from scratch and compiling them into task-specific prompts.

## Commands

Run directly from the repository root:

```bash
node ./tools/persona-cli/src/cli.js extract "Example Name" --strategy search-first --provider tavily
node ./tools/persona-cli/src/cli.js extract "Yang Zhenning" --subject-type public-figure --strategy auto
node ./tools/persona-cli/src/cli.js extract "Yang Zhenning" --strategy hybrid --resume --provider tavily
node ./tools/persona-cli/src/cli.js extract "Yang Zhenning" --subject-type public-figure --strategy model-first --synthesis llm --llm-model gpt-4.1-mini
node ./tools/persona-cli/src/cli.js extract "Yang Zhenning" --strategy hybrid --synthesis llm --provider tavily --llm-model gpt-4.1-mini
node ./tools/persona-cli/src/cli.js refine yang_zhenning --asset default --synthesis auto
node ./tools/persona-cli/src/cli.js verify yang_zhenning --asset default --json
node ./tools/persona-cli/src/cli.js refine yang_zhenning --from-verification --claim-status weakly_supported,unsupported --json
node ./tools/persona-cli/src/cli.js promote yang_zhenning --json
node ./tools/persona-cli/src/cli.js validate example_name
node ./tools/persona-cli/src/cli.js compile example_name --mode advisory --task "Help with product strategy"
node ./tools/persona-cli/src/cli.js doctor example_name --fix
```

`extract` now performs:

- persona scaffolding
- strategy-aware routing: `model-first`, `search-first`, or `hybrid`
- Tavily-backed research collection when search is enabled
- source filtering and traceability
- first-pass search-backed draft synthesis when research is enabled
- manifest-based validation

`refine` performs:

- section-by-section cleanup over the existing draft
- targeted tightening for the default weak spots: `values_and_tradeoffs` and `logic_patterns`
- optional LLM cleanup over the current source map
- optional verification-guided cleanup that only revisits sections carrying weak or unsupported claims
- built-in asset cleanup that strips web fragments, headings, and stitched quotes before the draft is re-synthesized
- manifest-linked validation after the cleanup pass

`verify` performs:

- read-only auditing over the current draft
- claim-level support classification inside each section
- `verification.json` and `verification.md` report generation
- `manifest.verification` updates without rewriting the assets

`promote` performs:

- trust-state evaluation over the current persona
- explicit promotion from reusable draft to long-lived persona when the gates are met
- `manifest.promotion` updates plus per-asset promotion metadata
- clear blocker reporting when the persona is not ready yet

`compile` now performs:

- trust-aware asset layering into `core`, `support`, and `texture`
- hard preference for promoted skeleton assets
- down-weighting of weaker draft material instead of treating every asset equally
- layer metadata in the JSON output for easier debugging

## Extraction Strategies

- `model-first`: for well-known public figures or fictional characters when stable model/world knowledge is enough for a first draft. This mode scaffolds the persona without external search and records the intended follow-up in `manifest.json`.
- `search-first`: for obscure, private, or high-ambiguity personas. This is the strongest traceability path.
- `hybrid`: for verification or cleanup after a model-led first pass. Use it with `--resume` if you do not want to overwrite existing asset files.
- `auto`: resolves from `--subject-type`. `public-figure` and `fictional` resolve to `model-first`; everything else resolves to `search-first`.

## Synthesis Modes

- `template`: scaffold only. Useful when no LLM is configured.
- `heuristic`: use the built-in rule-based synthesis layer.
- `llm`: use an OpenAI-compatible chat completion endpoint to synthesize persona assets.
- `auto`: resolves from extraction strategy. `model-first` prefers LLM if configured, `hybrid` prefers LLM if configured, and `search-first` stays heuristic by default.

For `refine`, `auto` prefers `llm` when configured and falls back to `heuristic` otherwise.

## Verification-Guided Refinement

- Run `verify` first to produce `verification/verification.json`.
- Then run `refine --from-verification` to target only sections that still carry `weakly_supported` or `unsupported` claims.
- Use `--claim-status` if you want to widen or narrow the filter, for example to include `model_only`.
- This pass does not rewrite already stable sections, so it is safer than re-running a full refine across every section.

## Asset Cleanup

- When `biography` or `library` still read like stitched web snippets, run `refine --asset biography,library --synthesis heuristic`.
- When the whole persona draft is noisy, run `refine --asset all --synthesis heuristic`.
- The heuristic cleaner removes obvious page junk first, then compresses each section back into shorter persona-style synthesis.
- Cleanup is conservative by design. If a section becomes too thin after junk removal, it will fall back to a provisional note instead of pretending the section is mature.

## Promotion

- Run `promote` after `verify` and any targeted cleanup pass when you want to treat the persona as long-lived reusable material.
- Promotion requires a stable skeleton, a clean verification report, and at least one refinement pass.
- A promoted persona can compile without `--force` even if `validate` still regards some supporting assets as draft-like.
- Promotion is explicit. The CLI will not silently elevate a persona just because a previous step happened to look good.

## Compiler 2.0

- `compile` no longer flattens every asset into one long prompt block.
- Promoted and high-trust assets feed `Core Persona Constraints`.
- Secondary but useful assets feed `Supporting Interpretation`.
- Draft-like soft material is compressed into `Texture Guardrails`.
- The JSON prompt artifact records which assets landed in each layer.

## Skill Evals

- The skill wrappers now include lightweight regression prompts in:
  - `.codex/skills/persona-extractor/evals/evals.json`
  - `.codex/skills/persona-compiler/evals/evals.json`
- Use them as manual with-skill vs baseline checks when you change skill descriptions, trigger wording, or workflow guidance.
- The first goal is not full automation. The first goal is to keep trigger behavior and routing stable while the skills evolve.

## Environment

Copy `.env.example` to `.env` or export:

```text
TAVILY_API_KEY
PERSONA_LLM_API_KEY
PERSONA_LLM_MODEL
PERSONA_LLM_BASE_URL
```

The LLM settings fall back to `OPENAI_API_KEY`, `OPENAI_MODEL`, and `OPENAI_BASE_URL`, so any OpenAI-compatible endpoint can be used.

## Layout

- `tools/persona-cli`: shared CLI and core modules
- `.codex/skills/persona-extractor`: skill wrapper for creating personas
- `.codex/skills/persona-compiler`: skill wrapper for compiling prompts
- `personas/`: generated persona workspaces
- `docs/plans/`: design and planning documents
