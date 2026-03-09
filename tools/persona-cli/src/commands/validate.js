import path from "node:path";
import { loadManifest, saveManifest } from "../core/manifest.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import { slugify } from "../core/utils.js";

export async function runValidate({ args, flags, cwd }) {
  const personaArg = args[0];
  if (!personaArg) {
    throw new Error("validate requires a persona slug or path.");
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
  await saveManifest(personaDir, manifest);

  return {
    ok: validation.ok,
    summary: validation.summary,
    details: [
      ...validation.details,
      ...(manifest.promotion?.status && manifest.promotion.status !== "not_promoted"
        ? [`Promotion: ${manifest.promotion.status} (${manifest.promotion.summary})`]
        : []),
      ...(manifest.verification?.overallStatus && manifest.verification.overallStatus !== "not_run"
        ? [
            `Verification: ${manifest.verification.overallStatus} (${manifest.verification.summary})`
          ]
        : [])
    ],
    warnings: validation.warnings,
    data: {
      personaDir,
      validation
    }
  };
}
