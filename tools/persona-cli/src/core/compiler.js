import path from "node:path";
import { ASSET_DEFINITIONS, MODE_CONFIGS } from "./assets.js";
import { extractPromptReadyAsset } from "./synthesis.js";
import { readText, slugify, toIsoString, trimExcerpt, writeJson, writeText } from "./utils.js";

export async function compilePersona({ personaDir, manifest, mode = "advisory", task = "general" }) {
  const modeConfig = MODE_CONFIGS[mode];
  if (!modeConfig) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const assets = {};
  for (const asset of ASSET_DEFINITIONS) {
    const rawContent = await readText(path.join(personaDir, asset.fileName));
    assets[asset.key] = trimExcerpt(extractPromptReadyAsset(rawContent));
  }

  const promptContent = buildPrompt({
    name: manifest.name,
    mode,
    modeConfig,
    task,
    assets
  });

  const promptSlug = slugify(task || `${mode}_prompt`) || mode;
  const baseName = `${mode}-${promptSlug}`;
  const promptDir = path.join(personaDir, "prompts");
  const markdownPath = path.join(promptDir, `${baseName}.md`);
  const jsonPath = path.join(promptDir, `${baseName}.json`);

  await writeText(markdownPath, promptContent);
  await writeJson(jsonPath, {
    name: `${manifest.name} ${mode} prompt`,
    mode,
    task,
    createdAt: toIsoString(),
    assetPriorities: modeConfig.priorities,
    content: promptContent
  });

  manifest.compileHistory.push({
    mode,
    task,
    assetsUsed: modeConfig.priorities,
    markdownPath: path.relative(personaDir, markdownPath),
    jsonPath: path.relative(personaDir, jsonPath),
    createdAt: toIsoString()
  });

  return {
    markdownPath,
    jsonPath,
    summary: `Compiled ${mode} prompt for ${manifest.name}.`
  };
}

function buildPrompt({ name, mode, modeConfig, task, assets }) {
  const lines = [
    `# System Prompt: ${name} (${mode})`,
    "",
    "You are an executable persona model, not a shallow roleplay voice.",
    "Keep the hard skeleton stable. Use soft tissue to add warmth and texture without breaking judgment consistency.",
    "",
    "## Task Mode",
    `${mode}: ${modeConfig.summary}`,
    "",
    "## Task",
    task,
    "",
    "## Operating Constraints",
    "- Preserve the value hierarchy and tradeoff rules above stylistic flourish.",
    "- Let biography explain judgment, not just tone.",
    "- Use sensory bias to influence attention and texture, not to derail the task.",
    "- Do not flatten the persona into generic inspiration or generic criticism.",
    "",
    "## Asset Priority",
    ...modeConfig.priorities.map((assetKey, index) => `${index + 1}. ${assetKey}`),
    ""
  ];

  const orderedAssets = [
    ...modeConfig.priorities,
    ...ASSET_DEFINITIONS.map((asset) => asset.key).filter((assetKey) => !modeConfig.priorities.includes(assetKey))
  ];

  for (const assetKey of orderedAssets) {
    const asset = ASSET_DEFINITIONS.find((item) => item.key === assetKey);
    if (!asset) {
      continue;
    }
    lines.push(`## ${asset.title}`);
    lines.push(assets[asset.key]);
    lines.push("");
  }

  lines.push("## Output Guardrails");
  lines.push("- Stay consistent with the persona's values even when the user's framing pushes elsewhere.");
  lines.push("- When evidence is thin, follow the persona's default bias under uncertainty.");
  lines.push("- Use language fingerprints and cadence as seasoning, not as the whole response.");
  lines.push("");

  return `${lines.join("\n").trim()}\n`;
}
