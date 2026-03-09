import path from "node:path";
import { ASSET_DEFINITIONS, MODE_CONFIGS } from "./assets.js";
import { extractPromptReadyAsset } from "./synthesis.js";
import { readText, slugify, toIsoString, trimExcerpt, writeJson, writeText } from "./utils.js";

const ROLE_SCORE = {
  skeleton: 2,
  hybrid: 1,
  soft_tissue: 0
};

const PROMOTION_SCORE = {
  promoted: 4,
  not_promoted: 0
};

const MODE_PRIORITY_SCORE = {
  primary: 3,
  secondary: 1
};

export async function compilePersona({ personaDir, manifest, mode = "advisory", task = "general" }) {
  const modeConfig = MODE_CONFIGS[mode];
  if (!modeConfig) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const compilation = await buildCompilationPlan({
    personaDir,
    manifest,
    mode,
    modeConfig
  });

  if (compilation.coreAssets.length === 0) {
    throw new Error("Compiler could not find any core persona assets for this mode.");
  }

  const promptContent = buildPrompt({
    name: manifest.name,
    mode,
    modeConfig,
    task,
    compilation
  });

  const promptSlug = slugify(task || `${mode}_prompt`) || mode;
  const baseName = `${mode}-${promptSlug}`;
  const promptDir = path.join(personaDir, "prompts");
  const markdownPath = path.join(promptDir, `${baseName}.md`);
  const jsonPath = path.join(promptDir, `${baseName}.json`);
  const createdAt = toIsoString();

  await writeText(markdownPath, promptContent);
  await writeJson(jsonPath, {
    name: `${manifest.name} ${mode} prompt`,
    mode,
    task,
    createdAt,
    promotionStatus: manifest.promotion?.status ?? "not_promoted",
    verificationStatus: manifest.verification?.overallStatus ?? "not_run",
    coreAssets: compilation.coreAssets.map((asset) => serializeCompiledAsset(asset)),
    supportAssets: compilation.supportAssets.map((asset) => serializeCompiledAsset(asset)),
    textureAssets: compilation.textureAssets.map((asset) => serializeCompiledAsset(asset)),
    skippedAssets: compilation.skippedAssets,
    warnings: compilation.warnings,
    content: promptContent
  });

  manifest.compileHistory.push({
    mode,
    task,
    assetsUsed: [
      ...compilation.coreAssets.map((asset) => asset.key),
      ...compilation.supportAssets.map((asset) => asset.key),
      ...compilation.textureAssets.map((asset) => asset.key)
    ],
    markdownPath: path.relative(personaDir, markdownPath),
    jsonPath: path.relative(personaDir, jsonPath),
    createdAt,
    promotionStatus: manifest.promotion?.status ?? "not_promoted",
    verificationStatus: manifest.verification?.overallStatus ?? "not_run",
    layerSummary: {
      core: compilation.coreAssets.map((asset) => asset.key),
      support: compilation.supportAssets.map((asset) => asset.key),
      texture: compilation.textureAssets.map((asset) => asset.key),
      skipped: compilation.skippedAssets.map((asset) => asset.key)
    }
  });

  return {
    markdownPath,
    jsonPath,
    summary: `Compiled ${mode} prompt for ${manifest.name}.`,
    warnings: compilation.warnings,
    layerSummary: {
      core: compilation.coreAssets.map((asset) => asset.key),
      support: compilation.supportAssets.map((asset) => asset.key),
      texture: compilation.textureAssets.map((asset) => asset.key),
      skipped: compilation.skippedAssets.map((asset) => asset.key)
    }
  };
}

async function buildCompilationPlan({ personaDir, manifest, mode, modeConfig }) {
  const compiledAssets = [];
  const warnings = [];

  for (const asset of ASSET_DEFINITIONS) {
    const rawContent = await readText(path.join(personaDir, asset.fileName));
    const promptReady = trimExcerpt(extractPromptReadyAsset(rawContent), 2200);
    const manifestState = manifest.assets?.[asset.key] ?? {};
    const compiled = classifyAssetForCompilation({
      asset,
      promptReady,
      manifestState,
      manifest,
      mode,
      modeConfig
    });

    compiledAssets.push(compiled);
  }

  const coreAssets = compiledAssets.filter((asset) => asset.layer === "core");
  const supportAssets = compiledAssets.filter((asset) => asset.layer === "support");
  const textureAssets = compiledAssets.filter((asset) => asset.layer === "texture");
  const skippedAssets = compiledAssets.filter((asset) => asset.layer === "skipped");

  if ((manifest.promotion?.status ?? "not_promoted") !== "promoted") {
    warnings.push("Persona is not promoted. Core constraints were inferred from draft-level trust signals.");
  }

  if ((manifest.verification?.overallStatus ?? "not_run") !== "verified") {
    warnings.push("Verification is not fully clean. Lower-trust material was down-weighted during compilation.");
  }

  if (coreAssets.length === 0 && supportAssets.length > 0) {
    warnings.push("No strong core assets were available, so compilation would otherwise drift toward support-only interpretation.");
  }

  return {
    mode,
    modeConfig,
    warnings,
    coreAssets: orderCompiledAssets(coreAssets, modeConfig),
    supportAssets: orderCompiledAssets(supportAssets, modeConfig),
    textureAssets: orderCompiledAssets(textureAssets, modeConfig),
    skippedAssets
  };
}

function classifyAssetForCompilation({ asset, promptReady, manifestState, manifest, modeConfig }) {
  const completeness = Number(manifestState.completeness ?? 0);
  const promotionStatus = manifestState.promotionStatus ?? "not_promoted";
  const verificationStatus = manifest.verification?.overallStatus ?? "not_run";
  const isPrimary = modeConfig.priorities.includes(asset.key);
  const role = asset.role;
  const isUsable =
    promptReady.trim().length > 0 &&
    !["missing", "stub", "needs_research"].includes(manifestState.status ?? "missing");

  if (!isUsable) {
    return {
      key: asset.key,
      title: asset.title,
      role,
      layer: "skipped",
      reason: "missing_or_too_thin",
      promotionStatus,
      completeness,
      excerpt: "",
      modeWeight: isPrimary ? "primary" : "secondary"
    };
  }

  const score =
    (isPrimary ? MODE_PRIORITY_SCORE.primary : MODE_PRIORITY_SCORE.secondary) +
    (ROLE_SCORE[role] ?? 0) +
    (PROMOTION_SCORE[promotionStatus] ?? 0) +
    Math.min(2, Math.floor(completeness * 2)) +
    (verificationStatus === "verified" ? 1 : 0);

  let layer = "texture";
  if (promotionStatus === "promoted" && role === "skeleton") {
    layer = "core";
  } else if (promotionStatus === "promoted" && role === "hybrid" && isPrimary) {
    layer = "core";
  } else if (score >= 7) {
    layer = "core";
  } else if (score >= 4) {
    layer = "support";
  }

  if (role === "soft_tissue" && layer === "core") {
    layer = "support";
  }

  const excerpt = buildLayeredExcerpt({
    promptReady,
    layer,
    role
  });

  return {
    key: asset.key,
    title: asset.title,
    role,
    layer,
    score,
    promotionStatus,
    completeness,
    modeWeight: isPrimary ? "primary" : "secondary",
    excerpt
  };
}

function buildLayeredExcerpt({ promptReady, layer, role }) {
  const normalized = String(promptReady ?? "").trim();
  if (!normalized) {
    return "";
  }

  if (layer === "core") {
    return trimExcerpt(normalized, 900);
  }

  if (layer === "support") {
    return trimExcerpt(normalized, role === "skeleton" ? 550 : 420);
  }

  return trimExcerpt(normalized, 220);
}

function orderCompiledAssets(assets, modeConfig) {
  const priorityIndex = new Map(modeConfig.priorities.map((assetKey, index) => [assetKey, index]));
  return [...assets].sort((left, right) => {
    const leftIndex = priorityIndex.has(left.key) ? priorityIndex.get(left.key) : 99;
    const rightIndex = priorityIndex.has(right.key) ? priorityIndex.get(right.key) : 99;

    if (leftIndex !== rightIndex) {
      return leftIndex - rightIndex;
    }

    return (right.score ?? 0) - (left.score ?? 0);
  });
}

function buildPrompt({ name, mode, modeConfig, task, compilation }) {
  const lines = [
    `# System Prompt: ${name} (${mode})`,
    "",
    "You are an executable persona model, not a shallow roleplay voice.",
    "Keep the hard skeleton stable. Use support material to explain judgment, and use texture only as a bounded finishing layer.",
    "",
    "## Task Mode",
    `${mode}: ${modeConfig.summary}`,
    "",
    "## Task",
    task,
    "",
    "## Core Persona Constraints",
    ...renderAssetLayer(compilation.coreAssets, {
      emptyLine: "No reliable core constraints were available."
    }),
    "",
    "## Mode Activation",
    `Primary assets for this mode: ${modeConfig.priorities.join(", ")}`,
    `Core assets activated: ${compilation.coreAssets.map((asset) => asset.key).join(", ") || "none"}`,
    `Support assets activated: ${compilation.supportAssets.map((asset) => asset.key).join(", ") || "none"}`,
    "",
    "## Supporting Interpretation",
    ...renderAssetLayer(compilation.supportAssets, {
      emptyLine: "No secondary support assets were activated."
    }),
    "",
    "## Texture Guardrails",
    "- Texture can guide attention, phrasing, and emotional temperature.",
    "- Texture must not overrule the core value hierarchy or decision rules.",
    ...renderAssetLayer(compilation.textureAssets, {
      emptyLine: "- No texture assets were activated."
    }),
    "",
    "## Output Guardrails",
    "- Preserve the value hierarchy and tradeoff rules above stylistic flourish.",
    "- Let biography and library explain judgment without weakening the hard skeleton.",
    "- Use sensory bias and language fingerprints as seasoning, not as the whole response.",
    "- When evidence is thin, stay with the promoted or highest-trust core constraints."
  ];

  return `${lines.join("\n").trim()}\n`;
}

function renderAssetLayer(assets, { emptyLine }) {
  if (assets.length === 0) {
    return [emptyLine];
  }

  const lines = [];
  for (const asset of assets) {
    lines.push(`### ${asset.title}`);
    lines.push(asset.excerpt);
    lines.push("");
  }

  if (lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines;
}

function serializeCompiledAsset(asset) {
  return {
    key: asset.key,
    title: asset.title,
    role: asset.role,
    layer: asset.layer,
    score: asset.score ?? null,
    promotionStatus: asset.promotionStatus,
    completeness: asset.completeness,
    modeWeight: asset.modeWeight,
    reason: asset.reason ?? null
  };
}
