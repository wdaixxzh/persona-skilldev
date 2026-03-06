# persona-skill

Shared Node.js CLI and skill wrappers for building persona assets from scratch and compiling them into task-specific prompts.

## Commands

Run directly from the repository root:

```bash
node ./tools/persona-cli/src/cli.js extract "Example Name" --provider tavily
node ./tools/persona-cli/src/cli.js validate example_name
node ./tools/persona-cli/src/cli.js compile example_name --mode advisory --task "Help with product strategy"
node ./tools/persona-cli/src/cli.js doctor example_name --fix
```

`extract` now performs:

- persona scaffolding
- Tavily-backed research collection
- source filtering and traceability
- first-pass draft synthesis for the five persona assets
- manifest-based validation

## Environment

Copy `.env.example` to `.env` or export:

```text
TAVILY_API_KEY
```

## Layout

- `tools/persona-cli`: shared CLI and core modules
- `.codex/skills/persona-extractor`: skill wrapper for creating personas
- `.codex/skills/persona-compiler`: skill wrapper for compiling prompts
- `personas/`: generated persona workspaces
- `docs/plans/`: design and planning documents
