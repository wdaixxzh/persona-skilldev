import path from "node:path";
import { ASSET_DEFINITIONS, buildAssetQueries, renderAssetTemplate } from "../core/assets.js";
import { compilePersona } from "../core/compiler.js";
import { createManifest, loadManifest, saveManifest } from "../core/manifest.js";
import { filterResultsForPersona } from "../core/research.js";
import { synthesizeAssetDraft } from "../core/synthesis.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import {
  canonicalizeUrl,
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
  const aliases = String(flags.alias ?? "")
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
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
  const sourceIdByUrl = new Map(
    sourceCatalog.map((source) => [source.canonicalUrl ?? canonicalizeUrl(source.url), source.id])
  );
  const researchByAsset = {};
  const warnings = [];

  try {
    const provider = getProvider(providerName);
    for (const asset of ASSET_DEFINITIONS) {
      const queries = buildAssetQueries(personaName, aliases, asset.key);
      const rawResults = [];

      for (const query of queries) {
        const queryResults = await provider.search(query, {
          maxResults: Number(flags["max-results"] ?? 5),
          searchDepth: flags["search-depth"] ?? "advanced"
        });
        rawResults.push(...queryResults);
      }

      const results = filterResultsForPersona({
        personaName,
        aliases,
        assetKey: asset.key,
        results: rawResults
      });

      researchByAsset[asset.key] = results;
      for (const result of results) {
        const canonicalUrl = result.canonicalUrl ?? canonicalizeUrl(result.url);
        const existingId = sourceIdByUrl.get(canonicalUrl);
        if (existingId) {
          const existingSource = sourceCatalog.find((source) => source.id === existingId);
          if (existingSource && !existingSource.assetKeys.includes(asset.key)) {
            existingSource.assetKeys.push(asset.key);
          }
          continue;
        }

        const newId = `S${sourceCatalog.length + 1}`;
        sourceIdByUrl.set(canonicalUrl, newId);
        sourceCatalog.push({
          id: newId,
          title: result.title,
          url: result.url,
          canonicalUrl,
          provider: providerName,
          retrievedAt: toIsoString(),
          summary: result.summary ?? "",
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
    const content =
      leads.length > 0
        ? synthesizeAssetDraft({
            asset,
            personaName,
            aliases,
            results: leads,
            sourceIdByUrl
          })
        : renderAssetTemplate(asset, personaName, leads);
    await writeText(assetPath, content);
  }

  manifest = {
    ...manifest,
    name: personaName,
    slug,
    searchProvider: providerName,
    aliases,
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
