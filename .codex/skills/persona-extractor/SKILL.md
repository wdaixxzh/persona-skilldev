---
name: persona-extractor
description: Create or continue a persona build from scratch. Use this skill when the user wants to extract, mine, research, scaffold, refine, verify, or promote a persona from just a name, a public figure, or a rough draft into structured persona assets such as biography, library, sensory_bias, logic_patterns, and values_and_tradeoffs before prompt compilation.
---

# Persona Extractor

Use this skill when the user wants to create a new persona from zero.

Regression prompts for this skill live in `evals/evals.json`.

## Workflow

1. Ask for the target persona name if it is missing.
2. Run the shared CLI:

```powershell
node tools/persona-cli/src/cli.js extract "<Target Name>" --strategy search-first --provider tavily --json
```

For well-known public figures or fictional characters, prefer:

```powershell
node tools/persona-cli/src/cli.js extract "<Target Name>" --subject-type public-figure --strategy auto --json
```

If an OpenAI-compatible LLM is configured and you want a real model-led first draft instead of a scaffold, prefer:

```powershell
node tools/persona-cli/src/cli.js extract "<Target Name>" --subject-type public-figure --strategy model-first --synthesis llm --llm-model "<Model>" --json
```

If you already have a model-led draft and want search-backed verification without overwriting files, rerun:

```powershell
node tools/persona-cli/src/cli.js extract "<Target Name>" --strategy hybrid --resume --provider tavily --json
```

3. Review the generated markdown assets in `personas/<slug>/`.
4. In `search-first` or `hybrid`, the CLI will auto-synthesize a first-pass draft for:
   - formation history
   - mental models
   - sensory bias
   - logic patterns
   - values and tradeoffs
5. In `model-first`, the CLI will either:
   - generate a real LLM first draft when `--synthesis llm` is configured, or
   - scaffold the five assets with mode-aware guidance when no LLM provider is available.
6. Review and tighten the draft where source snippets are noisy or too literal.
7. If the draft is structurally there but `values_and_tradeoffs` or `logic_patterns` are still noisy, run:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --asset default --synthesis auto --json
```

8. If `biography` or `library` still look like stitched source fragments, run a broader cleanup pass:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --asset biography,library --synthesis heuristic --json
```

If the whole draft is noisy, use:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --asset all --synthesis heuristic --json
```

9. Audit support strength before treating the draft as long-lived canon:

```powershell
node tools/persona-cli/src/cli.js verify <slug> --asset default --json
```

10. If verification reports `weakly_supported` or `unsupported` claims, run a targeted cleanup pass:

```powershell
node tools/persona-cli/src/cli.js refine <slug> --from-verification --claim-status weakly_supported,unsupported --json
```

11. Run validation:

```powershell
node tools/persona-cli/src/cli.js validate <slug> --json
```

12. If you want to treat the persona as long-lived reusable material rather than a working draft, run:

```powershell
node tools/persona-cli/src/cli.js promote <slug> --json
```

13. If the persona is compilable or promoted, either:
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
- For public figures, prefer model-first drafting before paying the cost of search verification.
- When an LLM draft exists, use `hybrid --resume` to collect evidence without destroying the original draft.
- Use `refine` as the second stage when the draft exists but still feels too literal, too stitched, or too second-hand.
- If `biography` or `library` still look like captured webpages, use a heuristic cleanup pass before trusting the draft shape.
- Use `verify` to separate source-backed claims from weak or model-only claims before promoting the persona to long-lived use.
- After `verify`, prefer `refine --from-verification` over a blind full refine so the stable sections stay untouched.
- Use `promote` only when you want the persona to graduate from a working draft into long-lived reusable canon.

## Recovery

If files or metadata are missing, run:

```powershell
node tools/persona-cli/src/cli.js doctor <slug> --fix --json
```
