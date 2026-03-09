import path from "node:path";
import { loadManifest, saveManifest } from "../core/manifest.js";
import { promotePersona } from "../core/promote.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import { slugify } from "../core/utils.js";

export async function runPromote({ args, flags, cwd }) {
  const personaArg = args[0];
  if (!personaArg) {
    throw new Error("promote requires a persona slug or path.");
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
  const promotion = await promotePersona({
    manifest,
    validation
  });
  await saveManifest(personaDir, manifest);

  return {
    ok: promotion.ok,
    summary: promotion.summary,
    details: [
      `Persona directory: ${personaDir}`,
      `Promotion status: ${manifest.promotion?.status ?? "not_promoted"}`,
      ...promotion.details
    ],
    warnings: promotion.warnings,
    data: {
      personaDir,
      validation,
      promotion: promotion.promotionRecord,
      blockedBy: promotion.blockedBy,
      nextActions: promotion.nextActions
    }
  };
}
