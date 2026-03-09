import path from "node:path";
import { loadManifest, saveManifest } from "../core/manifest.js";
import { resolveVerifyAssetKeys, verifyPersona } from "../core/verify.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import { slugify } from "../core/utils.js";

export async function runVerify({ args, flags, cwd }) {
  const personaArg = args[0];
  if (!personaArg) {
    throw new Error("verify requires a persona slug or path.");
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

  const assetKeys = resolveVerifyAssetKeys(flags.asset);
  if (assetKeys.length === 0) {
    throw new Error("verify did not receive any valid asset keys.");
  }

  const verification = await verifyPersona({
    personaDir,
    manifest,
    assetKeys
  });
  await saveManifest(personaDir, manifest);

  return {
    ok: true,
    summary: verification.summary,
    details: [
      `Persona directory: ${personaDir}`,
      `Verified assets: ${assetKeys.join(", ")}`,
      ...verification.details
    ],
    warnings: verification.warnings,
    data: {
      personaDir,
      assetKeys,
      verification: verification.data.verification,
      verificationPath: verification.data.verificationPath,
      markdownPath: verification.data.markdownPath
    }
  };
}
