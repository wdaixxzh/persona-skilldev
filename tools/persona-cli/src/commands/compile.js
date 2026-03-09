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
  const isPromoted = manifest.promotion?.status === "promoted";
  if (!validation.compilable && !isPromoted && !flags.force) {
    throw new Error(
      "Persona is not compilable or promoted yet. Run validate, promote a stable persona, or pass --force."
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
      `Promotion status: ${manifest.promotion?.status ?? "not_promoted"}`,
      `Compilation layers: core=${compileResult.layerSummary.core.join(", ") || "none"}; support=${compileResult.layerSummary.support.join(", ") || "none"}; texture=${compileResult.layerSummary.texture.join(", ") || "none"}`,
      `Markdown output: ${compileResult.markdownPath}`,
      `JSON output: ${compileResult.jsonPath}`
    ],
    warnings: [
      ...validation.warnings,
      ...(compileResult.warnings ?? []),
      ...(isPromoted
        ? []
        : ["This prompt was compiled from a non-promoted persona. Treat it as provisional unless you trust the draft state."])
    ],
    data: {
      personaDir,
      validation,
      compileResult
    }
  };
}
