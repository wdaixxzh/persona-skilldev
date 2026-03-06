import path from "node:path";
import { compilePersona } from "../core/compiler.js";
import { loadManifest, saveManifest } from "../core/manifest.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import { slugify } from "../core/utils.js";

export async function runCompile({ args, flags, cwd }) {
  const personaArg = args[0];
  if (!personaArg) {
    throw new Error("compile requires a persona slug or path.");
  }

  const workspaceRoot = await resolveWorkspaceRoot(flags.workspace ?? cwd);
  const personasRoot = resolvePersonasRoot(workspaceRoot, flags["persona-root"]);
  const personaDir = path.isAbsolute(personaArg)
    ? personaArg
    : path.join(personasRoot, slugify(personaArg));
  const manifest = await loadManifest(personaDir);

  if (!manifest) {
    throw new Error(`No manifest found at ${personaDir}.`);
  }

  const validation = await validatePersona(personaDir, manifest);
  if (!validation.compilable && !flags.force) {
    throw new Error(
      "Persona is not compilable yet. Run validate, complete the skeleton assets, or pass --force."
    );
  }

  const mode = flags.mode ?? "advisory";
  const task = flags.task ?? `General ${mode} output`;
  const compileResult = await compilePersona({
    personaDir,
    manifest,
    mode,
    task
  });

  await saveManifest(personaDir, manifest);

  return {
    ok: true,
    summary: compileResult.summary,
    details: [
      `Persona directory: ${personaDir}`,
      `Markdown output: ${compileResult.markdownPath}`,
      `JSON output: ${compileResult.jsonPath}`
    ],
    warnings: validation.warnings,
    data: {
      personaDir,
      validation,
      compileResult
    }
  };
}
