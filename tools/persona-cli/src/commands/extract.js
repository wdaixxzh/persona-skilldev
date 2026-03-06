import path from "node:path";
import { ASSET_DEFINITIONS, buildAssetQuery, renderAssetTemplate } from "../core/assets.js";
import { compilePersona } from "../core/compiler.js";
import { createManifest, loadManifest, saveManifest } from "../core/manifest.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import {
  ensureDir,
  fileExists,
  readJson,
  slugify,
  toIsoString,
  writeJson,
  writeText
} from "../core/utils.js";
import { getProvider } from "../providers/index.js";

export async function runExtract({ args, flags, cwd }) {
  const personaName = args[0];
  if (!personaName) {
    throw new Error("extract requires a persona name.");
  }

  const workspaceRoot = await resolveWorkspaceRoot(flags.workspace ?? cwd);
  const personasRoot = resolvePersonasRoot(workspaceRoot, flags["persona-root"]);
  const slug = slugify(personaName);
  const personaDir = path.join(personasRoot, slug);
  const manifestPath = path.join(personaDir, "manifest.json");
  const providerName = flags.provider ?? "tavily";
  const shouldResume = Boolean(flags.resume);
  const shouldCompile = Boolean(flags.compile);

  await ensureDir(personasRoot);
  await ensureDir(personaDir);
  await ensureDir(path.join(personaDir, "sources"));
  await ensureDir(path.join(personaDir, "prompts"));

  let manifest =
    (await loadManifest(personaDir)) ??
    createManifest({
      name: personaName,
      slug,
      provider: providerName
    });

  const sourceCatalog = (await readJson(path.join(personaDir, "sources", "research.json"), [])) ?? [];
  const researchByAsset = {};
  const warnings = [];

  try {
    const provider = getProvider(providerName);
    for (const asset of ASSET_DEFINITIONS) {
      const query = buildAssetQuery(personaName, asset.key);
      const results = await provider.search(query, {
        maxResults: Number(flags["max-results"] ?? 5),
        searchDepth: flags["search-depth"] ?? "advanced"
      });

      researchByAsset[asset.key] = results;
      for (const result of results) {
        sourceCatalog.push({
          title: result.title,
          url: result.url,
          provider: providerName,
          retrievedAt: toIsoString(),
          assetKeys: [asset.key]
        });
      }
    }
  } catch (error) {
    warnings.push(`Search step skipped or failed: ${error.message}`);
  }

  for (const asset of ASSET_DEFINITIONS) {
    const assetPath = path.join(personaDir, asset.fileName);
    const alreadyExists = await fileExists(assetPath);
    if (alreadyExists && shouldResume) {
      continue;
    }

    const leads = researchByAsset[asset.key] ?? [];
    await writeText(assetPath, renderAssetTemplate(asset, personaName, leads));
  }

  manifest = {
    ...manifest,
    name: personaName,
    slug,
    searchProvider: providerName,
    sources: sourceCatalog,
    nextActions: [
      "Review the five markdown assets and replace placeholders with synthesized persona material.",
      "Run validate to check whether the hard skeleton is stable enough.",
      "Run compile once the persona is marked compilable."
    ]
  };

  for (const asset of ASSET_DEFINITIONS) {
    manifest.assets[asset.key] = {
      ...manifest.assets[asset.key],
      path: asset.fileName,
      role: asset.role,
      sourceCount: (researchByAsset[asset.key] ?? []).length
    };
  }

  const validation = await validatePersona(personaDir, manifest);
  await writeJson(path.join(personaDir, "sources", "research.json"), sourceCatalog);

  let compileResult = null;
  if (shouldCompile && validation.compilable) {
    compileResult = await compilePersona({
      personaDir,
      manifest,
      mode: flags.mode ?? "advisory",
      task: flags.task ?? `General guidance as ${personaName}`
    });
  }

  await saveManifest(personaDir, manifest);

  return {
    ok: true,
    summary: `Persona scaffold prepared at ${personaDir}.`,
    details: [
      `Workspace: ${workspaceRoot}`,
      `Persona root: ${personasRoot}`,
      `Search provider: ${providerName}`,
      validation.summary,
      ...(compileResult ? [compileResult.summary] : [])
    ],
    warnings,
    data: {
      workspaceRoot,
      personaDir,
      manifestPath,
      validation,
      compileResult
    }
  };
}
