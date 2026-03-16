import path from "node:path";
import { ASSET_DEFINITIONS, buildAssetQueries, renderAssetTemplate } from "../core/assets.js";
import { compilePersona } from "../core/compiler.js";
import {
  buildNextActionsForStrategy,
  resolveExtractionStrategy,
  resolveSynthesisStrategy
} from "../core/extraction-strategy.js";
import { synthesizeAssetWithLlm } from "../core/llm-synthesis.js";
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
import { getLlmProvider, getProvider } from "../providers/index.js";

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
  const subjectType = flags["subject-type"] ?? "auto";
  const strategy = resolveExtractionStrategy({
    requestedMode: flags.strategy ?? flags["extraction-mode"] ?? "auto",
    subjectType
  });
  const providerName = strategy.searchEnabled ? flags.provider ?? "tavily" : null;
  const llmProviderName = flags["llm-provider"] ?? process.env.PERSONA_LLM_PROVIDER ?? "openai-compatible";
  const llmConfig = {
    model: flags["llm-model"] ?? process.env.PERSONA_LLM_MODEL ?? process.env.OPENAI_MODEL ?? null,
    baseUrl:
      flags["llm-base-url"] ?? process.env.PERSONA_LLM_BASE_URL ?? process.env.OPENAI_BASE_URL ?? null,
    apiKey: process.env.PERSONA_LLM_API_KEY ?? process.env.OPENAI_API_KEY ?? null,
    temperature: Number(flags.temperature ?? 0.2),
    maxTokens: Number(flags["max-tokens"] ?? 2600)
  };
  const synthesisStrategy = resolveSynthesisStrategy({
    extractionStrategy: strategy,
    requestedMode: flags.synthesis ?? "auto",
    llmAvailable: Boolean(llmConfig.model && llmConfig.apiKey)
  });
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
      provider: providerName,
      strategy,
      synthesisStrategy
    });

  const sourceCatalog = (await readJson(path.join(personaDir, "sources", "research.json"), [])) ?? [];
  const sourceIdByUrl = new Map(
    sourceCatalog.map((source) => [source.canonicalUrl ?? canonicalizeUrl(source.url), source.id])
  );
  const researchByAsset = {};
  const warnings = [];
  const llmProvider =
    synthesisStrategy.resolvedMode === "llm"
      ? getLlmProvider(llmProviderName, llmConfig)
      : null;

  if (strategy.searchEnabled) {
    try {
      const provider = getProvider(providerName);
      const searchOptions = {
        maxResults: Number(flags["max-results"] ?? 5),
        searchDepth: flags["search-depth"] ?? "advanced"
      };
      const assetRuns = await Promise.allSettled(
        ASSET_DEFINITIONS.map(async (asset) => {
          const queries = buildAssetQueries(personaName, aliases, asset.key);
          const queryRuns = await Promise.allSettled(
            queries.map((query) => provider.search(query, searchOptions))
          );
          const queryFailures = queryRuns.flatMap((queryRun, index) =>
            queryRun.status === "rejected"
              ? [`${asset.key}:${queries[index] ?? "query"} -> ${queryRun.reason?.message ?? String(queryRun.reason)}`]
              : []
          );
          const rawResults = queryRuns.flatMap((queryRun) =>
            queryRun.status === "fulfilled" ? queryRun.value : []
          );

          const filteredResults = filterResultsForPersona({
            personaName,
            aliases,
            assetKey: asset.key,
            results: rawResults
          });

          return {
            assetKey: asset.key,
            queryFailures,
            filterWarning:
              rawResults.length > 0 && filteredResults.length === 0
                ? `${asset.key}: research results were retrieved but all were filtered out as low-confidence or off-target.`
                : null,
            results: filteredResults
          };
        })
      );

      for (const assetRun of assetRuns) {
        if (assetRun.status !== "fulfilled") {
          warnings.push(`Asset search failed: ${assetRun.reason?.message ?? String(assetRun.reason)}`);
          continue;
        }

        const { assetKey, results, queryFailures = [], filterWarning = null } = assetRun.value;
        warnings.push(...queryFailures);
        if (filterWarning) {
          warnings.push(filterWarning);
        }
        researchByAsset[assetKey] = results;
        for (const result of results) {
          const canonicalUrl = result.canonicalUrl ?? canonicalizeUrl(result.url);
          const existingId = sourceIdByUrl.get(canonicalUrl);
          if (existingId) {
            const existingSource = sourceCatalog.find((source) => source.id === existingId);
            if (existingSource && !existingSource.assetKeys.includes(assetKey)) {
              existingSource.assetKeys.push(assetKey);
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
            languageHint: result.languageHint ?? null,
            sourceTier: result.sourceTier ?? "medium",
            assetKeys: [assetKey]
          });
        }
      }
    } catch (error) {
      warnings.push(`Search step skipped or failed: ${error.message}`);
    }
  } else {
    warnings.push("Search step skipped by strategy.");
  }

  if (strategy.resolvedMode === "model-first" && synthesisStrategy.resolvedMode === "template") {
    warnings.push(
      "LLM synthesis is not configured, so model-first mode fell back to guided templates only."
    );
  }

  for (const asset of ASSET_DEFINITIONS) {
    const assetPath = path.join(personaDir, asset.fileName);
    const alreadyExists = await fileExists(assetPath);
    if (alreadyExists && shouldResume) {
      continue;
    }

    const leads = researchByAsset[asset.key] ?? [];
    const content =
      synthesisStrategy.resolvedMode === "llm"
        ? await synthesizeAssetWithLlm({
            asset,
            personaName,
            aliases,
            strategy,
            results: leads,
            sourceIdByUrl,
            llmProvider,
            llmConfig
          })
        : leads.length > 0
        ? synthesizeAssetDraft({
            asset,
            personaName,
            aliases,
            results: leads,
            sourceIdByUrl
          })
        : renderAssetTemplate(asset, personaName, leads, {
            extractionMode: strategy.resolvedMode
          });
    await writeText(assetPath, content);
  }

  manifest = {
    ...manifest,
    name: personaName,
    slug,
    searchProvider: providerName,
    extractionStrategy: strategy,
    synthesisStrategy: {
      ...synthesisStrategy,
      provider: synthesisStrategy.resolvedMode === "llm" ? llmProviderName : null,
      model: synthesisStrategy.resolvedMode === "llm" ? llmConfig.model : null
    },
    aliases,
    sources: sourceCatalog,
    nextActions: buildNextActionsForStrategy(strategy, synthesisStrategy)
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
      `Extraction strategy: ${strategy.resolvedMode} (requested ${strategy.requestedMode}, subject type ${strategy.subjectType})`,
      `Strategy summary: ${strategy.summary}`,
      `Synthesis mode: ${synthesisStrategy.resolvedMode} (requested ${synthesisStrategy.requestedMode})`,
      `Synthesis summary: ${synthesisStrategy.summary}`,
      `Search provider: ${providerName ?? "none"}`,
      ...(synthesisStrategy.resolvedMode === "llm"
        ? [`LLM provider: ${llmProviderName} (${llmConfig.model})`]
        : []),
      validation.summary,
      ...(compileResult ? [compileResult.summary] : [])
    ],
    warnings,
    data: {
      workspaceRoot,
      personaDir,
      manifestPath,
      extractionStrategy: strategy,
      synthesisStrategy,
      validation,
      compileResult
    }
  };
}
