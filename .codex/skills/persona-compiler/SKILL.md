---
name: persona-compiler
description: Compile an existing persona into a task-specific prompt. Use this skill when the user wants to turn a persona, persona assets, or a promoted draft into an advisory, creative, critic, or system prompt for a concrete task, especially when they already have extracted assets and want trust-aware prompt compilation instead of rebuilding the persona.
---

# Persona Compiler

Use this skill when the user already has a persona and wants a prompt for a specific task.

Regression prompts for this skill live in `evals/evals.json`.

## Workflow

1. Ask for the target persona if it is missing.
2. Validate the persona before compiling:

```powershell
node tools/persona-cli/src/cli.js validate <slug> --json
```

3. If the key assets are still noisy drafts, tighten them first:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --asset default --synthesis auto --json
```

4. If `biography` or `library` still read like stitched source snippets, run a broader cleanup pass before compiling:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --asset biography,library --synthesis heuristic --json
```

5. If you want to know which claims are source-backed before compiling, run:

```powershell
node tools/persona-cli/src/cli.js verify <slug> --asset default --json
```

6. If verification shows weak or unsupported claims in the key assets, tighten only those sections:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --from-verification --claim-status weakly_supported,unsupported --json
```

7. If the persona has passed verification and you want to trust it as a long-lived preset, run:

```powershell
node tools/persona-cli/src/cli.js promote <slug> --json
```

8. Choose the task mode:
   - `advisory` for advice and problem solving
   - `creative` for creation and generative writing
   - `critic` for review, critique, and debate

9. Compile the prompt:

```powershell
node tools/persona-cli/src/cli.js compile <slug> --mode <mode> --task "<Task>" --json
```

10. Review the generated files in `personas/<slug>/prompts/`.
11. If the persona assets are still marked `draft`, prefer a quick human refinement pass before using the prompt as a long-lived preset.

## Principles

- Use asset activation by task mode.
- Keep `values_and_tradeoffs.md` and `library.md` stable across tasks.
- Use `sensory_bias.md` and `logic_patterns.md` as texture, not as a substitute for judgment.
- Prefer traceable prompt generation over ad hoc prompt writing.
- If `values_and_tradeoffs` or `logic_patterns` still read like stitched source snippets, prefer `refine` before treating the prompt as reusable canon.
- If `biography` or `library` still read like captured page fragments, run heuristic cleanup before compiling so the compiler does not inherit web noise.
- If verification reports weak or model-only claims, treat the compiled prompt as provisional rather than canonical.
- If verification points to a few bad claims instead of a bad whole asset, prefer `refine --from-verification` so you do not destabilize the rest of the persona.
- Promotion is the formal trust upgrade. A promoted persona may still contain some draft-like support assets, but its hard skeleton and verification state are considered strong enough for long-lived reuse.
- Compiler 2.0 treats assets by trust layer: promoted constraints enter `core`, secondary assets enter `support`, and softer draft material only survives as `texture`.

## Recovery

If the persona is incomplete or metadata is broken, run:

```powershell
node tools/persona-cli/src/cli.js doctor <slug> --fix --json
```
