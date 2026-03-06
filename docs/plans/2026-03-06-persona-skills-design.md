# Persona Skills Redesign

Date: 2026-03-06
Status: validated design

## Goal

Redesign the `persona-extractor` and `persona-compiler` skills so they work as one coherent system:

- `persona-extractor` is the primary entry point for creating a persona from scratch.
- `persona-compiler` is the downstream entry point for turning a completed persona into task-specific prompts.
- Both skills share one implementation stack, one directory convention, one validation model, and one recovery model.

The system is not meant to imitate a person's surface style. It is meant to turn a person's growth, experience, knowledge, attention, judgment, and tradeoffs into executable persona constraints.

## Core Product Thesis

The design is based on this thesis:

> A usable AI persona is not a pile of facts or quotes. It is a stable interpretive system formed by growth history, knowledge sources, sensory bias, reasoning habits, and value tradeoffs.

This leads to two operating rules:

1. A persona must be extracted as assets that can change model behavior.
2. A prompt must be compiled by activating the right assets for the task, not by reusing one static character template.

## Human Model

The persona model should preserve human texture without sacrificing runtime stability.

The agreed design principle is:

> Hard skeleton stable, soft tissue warm.

### Hard skeleton

The hard skeleton contains the stable parts that should anchor behavior across tasks:

- core values
- tradeoff priorities
- recurring mental models
- durable interpretations of life experience

### Soft tissue

The soft tissue contains the human texture that gives the persona flavor without destabilizing it:

- sensory preferences
- aversions
- expressive rhythm
- emotional tone
- recurring images and attention patterns

The system should support tension, but not obvious contradiction that makes outputs unstable.

## Scope

This redesign includes:

- preserving both skills as separate user-facing entry points
- rebuilding the underlying implementation as a shared Node.js CLI
- adding a pluggable search provider interface
- supporting Tavily as the first real search backend
- fixing path assumptions and hard-coded skill references
- adding a manifest-driven validation and recovery model
- improving resumability and error handling

This redesign does not yet include:

- a frontend UI
- a public package release
- multiple search providers beyond the initial Tavily implementation

## Skill Strategy

The two skills remain visible and distinct:

### `persona-extractor`

Responsibilities:

- create a new persona workspace
- research and synthesize persona assets
- update persona status and source traceability
- validate whether the persona is mature enough to compile

This is the main workflow for the primary use case: creating a persona from zero.

### `persona-compiler`

Responsibilities:

- load an existing persona
- choose a task mode
- activate the right assets
- compile a task-specific prompt
- save prompt artifacts and compile metadata

This skill stays independently useful for already-built personas.

## Recommended Architecture

The implementation should be split into three layers.

### 1. Skills layer

Purpose:

- minimal user-facing instructions
- command selection
- agent interaction and fallback guidance

The skill files should become thin wrappers around CLI usage instead of containing the business logic themselves.

### 2. CLI layer

Purpose:

- stable command interface for people, agents, and future UI
- human-readable output by default
- machine-readable JSON output on demand

The CLI should expose one executable, for example `persona`.

### 3. Core layer

Purpose:

- workspace discovery
- path resolution
- persona scaffolding
- search provider abstraction
- Tavily integration
- synthesis pipeline
- manifest updates
- validation
- prompt compilation
- recovery logic

This core should not depend on any one skill file.

## Suggested Repository Layout

One practical layout for implementation:

```text
.codex/
  skills/
    persona-extractor/
      SKILL.md
    persona-compiler/
      SKILL.md

tools/
  persona-cli/
    package.json
    src/
      cli.ts
      commands/
        extract.ts
        validate.ts
        compile.ts
        doctor.ts
      core/
        workspace.ts
        manifest.ts
        assets.ts
        synthesis.ts
        compiler.ts
      providers/
        index.ts
        tavily.ts

personas/
docs/
  plans/
```

Exact folder names can change, but the system should clearly separate skill wrappers, CLI entry points, and reusable core modules.

## Persona Asset Model

Each persona should live in one directory under `personas/`.

Suggested structure:

```text
personas/
  <slug>/
    manifest.json
    biography.md
    library.md
    sensory_bias.md
    logic_patterns.md
    values_and_tradeoffs.md
    prompts/
    sources/
```

### Asset roles

`biography.md`

- persona formation history, not a generic timeline
- includes formative experiences, turning points, recurring wounds, enduring interpretations
- classified as hybrid

`library.md`

- books, thinkers, frameworks, models, repeated conceptual anchors
- answers how this person understands the world
- classified as skeleton

`sensory_bias.md`

- attention bias, comfort zones, disgust triggers, emotional texture
- adds human texture without dominating judgment
- classified as soft tissue

`logic_patterns.md`

- speaking rhythm, argument shape, persuasion style, judgment cadence
- bridges style and cognition
- classified as hybrid

`values_and_tradeoffs.md`

- value hierarchy, conflict rules, acceptable costs, default bias under uncertainty
- strongest source of stable behavior
- classified as skeleton

## Manifest Design

`manifest.json` is the persona control plane, not just a file index.

It should include at least:

```json
{
  "schemaVersion": 1,
  "name": "Example Name",
  "slug": "example_name",
  "status": "draft",
  "createdAt": "2026-03-06T00:00:00Z",
  "updatedAt": "2026-03-06T00:00:00Z",
  "searchProvider": "tavily",
  "assets": {},
  "maturity": {},
  "compilerReadiness": {},
  "sources": [],
  "compileHistory": [],
  "nextActions": []
}
```

### `assets`

Each asset entry should track:

- `path`
- `role`: `skeleton`, `hybrid`, or `soft_tissue`
- `status`: `missing`, `stub`, `draft`, `validated`, `needs_research`, `needs_human_review`
- `completeness`
- `confidence`
- `sourceCount`
- `updatedAt`
- `lastValidatedAt`

### `maturity`

This section should capture whether the persona is actually usable:

- `skeletonStable`
- `softTissueReady`
- `compilable`
- `needsHumanReview`
- `summary`

The `summary` should be a short diagnostic statement, not a biography.

### `compilerReadiness`

This section should state which task modes are ready and at what confidence:

- `advisory`
- `creative`
- `critic`

Example values:

- `high`
- `medium`
- `low`
- `blocked`

### `sources`

Source tracking must be traceable:

- original URL
- title
- provider
- retrieval timestamp
- normalized tags
- which assets this source informed

### `compileHistory`

Each compile record should include:

- mode
- task name or short description
- assets used
- output files
- timestamp

## Search Provider Model

Search must be pluggable.

The CLI and synthesis logic should depend on a provider interface, not on Tavily directly.

Suggested provider contract:

```ts
type SearchResult = {
  title: string;
  url: string;
  publishedAt?: string;
  summary?: string;
  snippet?: string;
  raw?: unknown;
  confidence?: number;
  tags?: string[];
};

interface SearchProvider {
  name: string;
  search(query: string, options?: SearchOptions): Promise<SearchResult[]>;
}
```

### Tavily support

Tavily should be the first production provider.

Expected environment variable:

```text
TAVILY_API_KEY
```

The provider should normalize Tavily responses into the common result format before synthesis begins.

## Extraction Rules

The extractor should not write a pretty mini-biography. It should write behaviorally useful persona assets.

### Rule 1: extract behavior before description

For each input signal, ask:

What future judgment, attention pattern, style choice, or tradeoff would this change?

If the answer is unclear, the signal should be deprioritized.

### Rule 2: extract interpretation, not only events

Events matter only after the system infers how the person interpreted them.

The extractor should prefer:

- what the person concluded
- what they became sensitive to
- what they started distrusting
- what they began to protect at all cost

### Rule 3: prefer repeated patterns over isolated anecdotes

Anecdotes can add texture, but repeated patterns should shape the core persona.

### Rule 4: use sensory detail in service of persona

Sensory material belongs mainly in `sensory_bias.md`, but only when it helps define how attention and emotion are filtered.

### Rule 5: make the skeleton summarizable

A valid persona skeleton should be expressible as a handful of hard statements such as:

- prefers control over speed
- accepts discomfort to preserve independence
- defaults to skepticism when evidence is thin

### Rule 6: do not let texture overpower structure

Quotes, style, and sensory texture should enrich the persona, not replace its value structure.

## Extract Workflow

`persona extract` should run as a staged workflow:

1. initialize
2. research
3. synthesize
4. validate
5. optionally compile

### Initialize

- resolve workspace root robustly
- create persona directory
- create five markdown assets
- create `manifest.json`
- create `sources/` and `prompts/`

### Research

- generate targeted search queries per asset type
- run provider searches
- normalize results
- store source metadata

### Synthesize

- convert normalized results into the five asset files
- write for persona usefulness, not article quality
- update per-asset confidence and completeness

### Validate

Check for quality, not only file existence.

Examples:

- Does `biography.md` include at least one clear formation arc or turning point?
- Does `library.md` include actual frameworks or durable influences?
- Does `values_and_tradeoffs.md` show a usable priority structure?
- Does `sensory_bias.md` contain concrete attention and aversion signals?

### Optional compile

If `--compile` is supplied and the persona is above the minimum compile threshold, continue into `persona compile`.

### Resume support

`extract` should support `--resume` so interrupted runs can continue from manifest state rather than starting over.

## Compile Workflow

`persona compile` should act as a constraint compiler, not a shallow template expander.

Inputs:

- persona assets
- manifest state
- selected task mode
- user task description

### Task modes

Initial modes:

- `advisory`
- `creative`
- `critic`

The design should stay open for future modes.

### Asset activation

Compilation should activate assets differently by mode.

Recommended defaults:

- `advisory`: prioritize `library.md`, `values_and_tradeoffs.md`, then `biography.md`
- `creative`: prioritize `sensory_bias.md`, `logic_patterns.md`, then `biography.md`
- `critic`: prioritize `values_and_tradeoffs.md`, `logic_patterns.md`, then `sensory_bias.md`

### Prompt layers

Each compiled prompt should contain:

1. identity constraints
2. cognitive constraints
3. value constraints
4. style constraints
5. negative constraints

Negative constraints are important. The compiler should explicitly forbid drift that would violate the persona skeleton.

### Compile outputs

Compilation should save:

- one markdown artifact
- one JSON artifact
- one compile history entry in `manifest.json`

## CLI Design

The system should provide a standard CLI entry point.

Suggested commands:

```bash
persona extract "<name>" --provider tavily --compile
persona validate <persona>
persona compile <persona> --mode advisory --task "..."
persona doctor <persona> --fix
```

### Output mode

Default output:

- human-readable logs
- clear stage progress
- actionable warnings

Optional output:

- `--json` for structured machine-readable output

This dual mode keeps the CLI useful for people, agents, and future UI.

### Exit codes

Suggested exit codes:

- `0`: success
- `10`: recoverable incomplete state
- `20`: configuration error
- `30`: external dependency failure
- `40`: asset quality insufficient, human review required

## Recovery and Doctoring

`persona doctor` should be the repair layer.

It should detect and optionally fix:

- broken workspace paths
- missing persona files
- damaged or incomplete manifest state
- orphaned prompt artifacts
- missing source mappings
- asset status mismatches

The system should prefer:

- diagnose clearly
- propose next action
- auto-fix only when safe

## Path and Generality Fixes

The redesign must remove current path fragility.

Required changes:

- no hard-coded `active_skills/...` paths
- no assumption that the current working directory is the skill root
- workspace discovery should be explicit and reusable
- persona root should be configurable
- all commands should work from any cwd within the workspace when possible

## Testing Strategy

The redesign should be testable at multiple layers.

### CLI tests

- command parsing
- required arguments
- exit codes
- `--json` output shape

### Asset synthesis tests

- fixed search fixtures produce expected asset structure
- skeleton fields are actually formed
- manifest updates remain coherent

### Compile tests

- golden tests for compiled prompt outputs
- check that key skeleton constraints appear
- verify task mode changes activation, not core identity

### Regression tests

- keep a small set of sample personas
- ensure changes to providers or compiler logic do not collapse persona stability

## Success Criteria

This redesign is successful when:

- a new persona can be created from zero through one primary extractor flow
- both skills remain independently usable
- the same shared core powers extraction, validation, compilation, and recovery
- Tavily-backed search works through a provider interface
- path handling is robust across different workspace layouts
- personas are evaluated by maturity and usefulness, not by file existence alone
- compiled prompts are traceable back to persona assets

## Migration Notes

The current Python scripts are useful as reference material but should not remain the long-term runtime path.

Migration direction:

- keep the existing skills
- replace Python workflow steps with Node CLI calls
- preserve current conceptual assets where useful
- rewrite path and persistence logic around the new manifest-driven model

## Future Expansion

Planned later, but not required in this phase:

- frontend UI over the same core modules
- additional search providers
- richer prompt mode catalog
- persona comparison and refinement tools

## Immediate Next Step

Implementation should begin with the shared Node CLI skeleton and the following first milestones:

1. workspace and path resolution
2. persona scaffolding and manifest creation
3. Tavily provider integration
4. extract and validate pipeline
5. compile and doctor commands
6. skill file rewrites to call the CLI
