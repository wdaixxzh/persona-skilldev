import path from "node:path";
import { ASSET_DEFINITIONS } from "./assets.js";
import { readJson, toIsoString, writeJson } from "./utils.js";

const CURRENT_SCHEMA_VERSION = 3;

export function createManifest({
  name,
  slug,
  provider,
  strategy = null,
  synthesisStrategy = null
}) {
  const timestamp = toIsoString();
  const assets = {};

  for (const asset of ASSET_DEFINITIONS) {
    assets[asset.key] = {
      path: asset.fileName,
      role: asset.role,
      status: "missing",
      completeness: 0,
      confidence: 0,
      sourceCount: 0,
      updatedAt: timestamp,
      lastValidatedAt: null
    };
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    name,
    slug,
    status: "draft",
    createdAt: timestamp,
    updatedAt: timestamp,
    searchProvider: provider ?? null,
    extractionStrategy: strategy,
    synthesisStrategy,
    assets,
    maturity: {
      skeletonStable: false,
      softTissueReady: false,
      compilable: false,
      needsHumanReview: true,
      summary: "Persona scaffold created. Asset synthesis still required."
    },
    compilerReadiness: {
      advisory: "blocked",
      creative: "blocked",
      critic: "blocked"
    },
    sources: [],
    compileHistory: [],
    refinementHistory: [],
    verification: {
      overallStatus: "not_run",
      verifiedAssets: [],
      weakClaims: 0,
      unsupportedClaims: 0,
      modelOnlyClaims: 0,
      lastVerifiedAt: null,
      summary: "Verification has not been run yet.",
      jsonPath: null,
      markdownPath: null
    },
    nextActions:
      strategy?.resolvedMode === "model-first" && synthesisStrategy?.resolvedMode !== "llm"
        ? [
            "Use stable world knowledge to draft the five persona assets.",
            "If traceability is needed later, rerun extract with --strategy hybrid --resume.",
            "Run validate before compiling."
          ]
        : strategy?.resolvedMode === "model-first"
          ? [
              "Review the LLM-generated model-first draft and keep only stable claims.",
              "If traceability is needed later, rerun extract with --strategy hybrid --resume.",
              "Run validate before compiling."
            ]
        : [
            "Review scaffolded asset files.",
            "Replace placeholders with synthesized persona material.",
            "Run validate before compiling."
          ]
  };
}

export async function loadManifest(personaDir) {
  return readJson(path.join(personaDir, "manifest.json"), null);
}

export async function saveManifest(personaDir, manifest) {
  manifest.schemaVersion = CURRENT_SCHEMA_VERSION;
  manifest.compileHistory = manifest.compileHistory ?? [];
  manifest.refinementHistory = manifest.refinementHistory ?? [];
  manifest.verification = manifest.verification ?? {
    overallStatus: "not_run",
    verifiedAssets: [],
    weakClaims: 0,
    unsupportedClaims: 0,
    modelOnlyClaims: 0,
    lastVerifiedAt: null,
    summary: "Verification has not been run yet.",
    jsonPath: null,
    markdownPath: null
  };
  manifest.updatedAt = toIsoString();
  await writeJson(path.join(personaDir, "manifest.json"), manifest);
}
