import path from "node:path";
import { ASSET_DEFINITIONS, renderAssetTemplate } from "../core/assets.js";
import { createManifest, loadManifest, saveManifest } from "../core/manifest.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import { ensureDir, fileExists, slugify, writeText } from "../core/utils.js";

export async function runDoctor({ args, flags, cwd }) {
  const personaArg = args[0];
  if (!personaArg) {
    throw new Error("doctor requires a persona slug or path.");
  }

  const workspaceRoot = await resolveWorkspaceRoot(flags.workspace ?? cwd);
  const personasRoot = resolvePersonasRoot(workspaceRoot, flags["persona-root"]);
  const personaDir = path.isAbsolute(personaArg)
    ? personaArg
    : path.join(personasRoot, slugify(personaArg));
  const personaName = path.basename(personaDir).replace(/_/g, " ");
  const fixes = [];

  await ensureDir(personasRoot);
  await ensureDir(personaDir);
  await ensureDir(path.join(personaDir, "sources"));
  await ensureDir(path.join(personaDir, "prompts"));

  let manifest = await loadManifest(personaDir);
  if (!manifest && flags.fix) {
    manifest = createManifest({
      name: personaName,
      slug: path.basename(personaDir),
      provider: flags.provider ?? null
    });
    fixes.push("Created missing manifest.json.");
  } else if (!manifest) {
    throw new Error(`No manifest found at ${personaDir}. Run with --fix to create one.`);
  }

  for (const asset of ASSET_DEFINITIONS) {
    const assetPath = path.join(personaDir, asset.fileName);
    const exists = await fileExists(assetPath);
    if (!exists && flags.fix) {
      await writeText(assetPath, renderAssetTemplate(asset, manifest.name));
      fixes.push(`Created missing asset file ${asset.fileName}.`);
    }
  }

  const validation = await validatePersona(personaDir, manifest);
  await saveManifest(personaDir, manifest);

  return {
    ok: true,
    summary:
      fixes.length > 0 ? "Persona doctor applied safe fixes." : "Persona doctor found no safe auto-fixes.",
    details: [...fixes, ...validation.details],
    warnings: validation.warnings,
    data: {
      personaDir,
      validation,
      fixes
    }
  };
}
