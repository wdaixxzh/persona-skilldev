---
name: persona-extractor
description: Create a persona from scratch by scaffolding assets, collecting research leads, validating maturity, and preparing it for compilation.
---

# Persona Extractor

Use this skill when the user wants to create a new persona from zero.

## Workflow

1. Ask for the target persona name if it is missing.
2. Run the shared CLI:

```powershell
node tools/persona-cli/src/cli.js extract "<Target Name>" --provider tavily --json
```

3. Review the generated markdown assets in `personas/<slug>/`.
4. The CLI will auto-synthesize a first-pass draft for:
   - formation history
   - mental models
   - sensory bias
   - logic patterns
   - values and tradeoffs
5. Review and tighten the draft where source snippets are noisy or too literal.
6. Run validation:

```powershell
node tools/persona-cli/src/cli.js validate <slug> --json
```

7. If the persona is compilable, either:
   - stop and hand off to `persona-compiler`, or
   - continue directly with:

```powershell
node tools/persona-cli/src/cli.js compile <slug> --mode advisory --task "<Task>" --json
```

## Principles

- Build a stable hard skeleton first.
- Add soft tissue for warmth, not instability.
- Extract interpretation, not just life events.
- Keep source traceability in `manifest.json` and `sources/research.json`.
- Treat auto-synthesized drafts as a working starting point, not finished canon.

## Recovery

If files or metadata are missing, run:

```powershell
node tools/persona-cli/src/cli.js doctor <slug> --fix --json
```
