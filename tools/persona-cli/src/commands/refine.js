import path from "node:path";
import { loadManifest, saveManifest } from "../core/manifest.js";
import {
  refinePersona,
  resolveRefineAssetKeys,
  resolveRefineSynthesisMode,
  resolveTargetClaimStatuses
} from "../core/refine.js";
import { validatePersona } from "../core/validation.js";
import { resolvePersonasRoot, resolveWorkspaceRoot } from "../core/workspace.js";
import { slugify } from "../core/utils.js";
import { getLlmProvider } from "../providers/index.js";

export async function runRefine({ args, flags, cwd }) {
  const personaArg = args[0];
  if (!personaArg) {
    throw new Error("refine requires a persona slug or path.");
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

  const llmConfig = {
    model: flags["llm-model"] ?? process.env.PERSONA_LLM_MODEL ?? process.env.OPENAI_MODEL ?? null,
    baseUrl:
      flags["llm-base-url"] ?? process.env.PERSONA_LLM_BASE_URL ?? process.env.OPENAI_BASE_URL ?? null,
    apiKey: process.env.PERSONA_LLM_API_KEY ?? process.env.OPENAI_API_KEY ?? null,
    temperature: Number(flags.temperature ?? 0.15),
    maxTokens: Number(flags["max-tokens"] ?? 2200)
  };
  const synthesisStrategy = resolveRefineSynthesisMode({
    requestedMode: flags.synthesis ?? "auto",
    llmAvailable: Boolean(llmConfig.model && llmConfig.apiKey)
  });
  const llmProviderName = flags["llm-provider"] ?? process.env.PERSONA_LLM_PROVIDER ?? "openai-compatible";
  const llmProvider =
    synthesisStrategy.resolvedMode === "llm"
      ? getLlmProvider(llmProviderName, llmConfig)
      : null;
  const assetKeys = resolveRefineAssetKeys(flags.asset);
  if (assetKeys.length === 0) {
    throw new Error("refine did not receive any valid asset keys.");
  }
  const verificationFilter = Boolean(flags["from-verification"])
    ? {
        enabled: true,
        targetStatuses: resolveTargetClaimStatuses(flags["claim-status"])
      }
    : null;

  const refineResult = await refinePersona({
    personaDir,
    manifest,
    assetKeys,
    synthesisStrategy,
    verificationFilter,
    llmProvider,
    llmConfig
  });
  const validation = await validatePersona(personaDir, manifest);
  await saveManifest(personaDir, manifest);

  return {
    ok: true,
    summary: refineResult.summary,
    details: [
      `Persona directory: ${personaDir}`,
      `Refined assets: ${assetKeys.join(", ")}`,
      `Refinement mode: ${synthesisStrategy.resolvedMode} (requested ${synthesisStrategy.requestedMode})`,
      ...(verificationFilter
        ? [`Verification filter: ${verificationFilter.targetStatuses.join(", ")}`]
        : []),
      ...(synthesisStrategy.resolvedMode === "llm"
        ? [`LLM provider: ${llmProviderName} (${llmConfig.model})`]
        : []),
      ...refineResult.details,
      validation.summary
    ],
    warnings: [...refineResult.warnings, ...validation.warnings],
    data: {
      personaDir,
      assetKeys,
      synthesisStrategy,
      verificationFilter,
      validation
    }
  };
}
