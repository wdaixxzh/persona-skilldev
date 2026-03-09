---
name: persona-compiler
description: Compile an existing persona into a task-specific prompt while preserving hard skeleton constraints and adding soft tissue for texture.
---

# Persona Compiler

Use this skill when the user already has a persona and wants a prompt for a specific task.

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

4. If you want to know which claims are source-backed before compiling, run:

```powershell
node tools/persona-cli/src/cli.js verify <slug> --asset default --json
```

5. Choose the task mode:
   - `advisory` for advice and problem solving
   - `creative` for creation and generative writing
   - `critic` for review, critique, and debate

6. Compile the prompt:

```powershell
node tools/persona-cli/src/cli.js compile <slug> --mode <mode> --task "<Task>" --json
```

7. Review the generated files in `personas/<slug>/prompts/`.
8. If the persona assets are still marked `draft`, prefer a quick human refinement pass before using the prompt as a long-lived preset.

## Principles

- Use asset activation by task mode.
- Keep `values_and_tradeoffs.md` and `library.md` stable across tasks.
- Use `sensory_bias.md` and `logic_patterns.md` as texture, not as a substitute for judgment.
- Prefer traceable prompt generation over ad hoc prompt writing.
- If `values_and_tradeoffs` or `logic_patterns` still read like stitched source snippets, prefer `refine` before treating the prompt as reusable canon.
- If verification reports weak or model-only claims, treat the compiled prompt as provisional rather than canonical.

## Recovery

If the persona is incomplete or metadata is broken, run:

```powershell
node tools/persona-cli/src/cli.js doctor <slug> --fix --json
```
