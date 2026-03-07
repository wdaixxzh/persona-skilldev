import path from "node:path";
import { ASSET_DEFINITIONS } from "./assets.js";
import { collectDocumentSourceIds, parseAssetDocument, renderAssetDocument } from "./asset-document.js";
import { containsCjk, readJson, readText, trimExcerpt, writeText } from "./utils.js";

export const DEFAULT_REFINE_ASSET_KEYS = ["values_and_tradeoffs", "logic_patterns"];

const VALID_REFINE_SYNTHESIS_MODES = new Set(["auto", "heuristic", "llm"]);
const RUNTIME_NOISE_PATTERNS = [
  /working synthesis[:：]/gi,
  /review and refine before treating this persona asset as canonical/gi,
  /this section already has .*? but .*? human/gi,
  /current synthesis remains too thin/gi,
  /no explicit evidence mapping was retained after refinement/gi,
  /^a more stable reading is that(?: under conflict| the persona accepts| under uncertainty| the speaking rhythm stays| the decision pattern favors| persuasion tends to move through| the recurring language carries)?\s*/i,
  /^较稳定的读法是，(?:遇到冲突时|这个人格愿意承担|在不确定时|他的表达节奏通常|他的判断路径更偏向|他的说服方式通常通过|他的语言痕迹常常带着)?/u
];
const SENTENCE_NOISE_PATTERNS = [
  /https?:\/\//i,
  /wikimedia commons|wikiquote|external links/i,
  /review manually|review and refine|working synthesis|seed signals/i,
  /source map|synthesis notes/i
];
const GENERIC_SECTION_LEADS = {
  "Priority Hierarchy": "A more stable reading is that",
  "Conflict Rules": "A more stable reading is that under conflict",
  "Acceptable Costs": "A more stable reading is that the persona accepts",
  "Defaults Under Uncertainty": "A more stable reading is that under uncertainty",
  "Speaking Rhythm": "A more stable reading is that the speaking rhythm stays",
  "Decision Algorithm": "A more stable reading is that the decision pattern favors",
  "Persuasion Style": "A more stable reading is that persuasion tends to move through",
  "Language Fingerprints": "A more stable reading is that the recurring language carries"
};
const GENERIC_SECTION_LEADS_ZH = {
  "Priority Hierarchy": "较稳定的读法是，",
  "Conflict Rules": "较稳定的读法是，遇到冲突时",
  "Acceptable Costs": "较稳定的读法是，这个人格愿意承担",
  "Defaults Under Uncertainty": "较稳定的读法是，在不确定时",
  "Speaking Rhythm": "较稳定的读法是，他的表达节奏通常",
  "Decision Algorithm": "较稳定的读法是，他的判断路径更偏向",
  "Persuasion Style": "较稳定的读法是，他的说服方式通常通过",
  "Language Fingerprints": "较稳定的读法是，他的语言痕迹常常带着"
};

export function resolveRefineAssetKeys(requestedAssets = null) {
  const normalized = String(requestedAssets ?? "default")
    .trim()
    .toLowerCase();

  if (!normalized || normalized === "default") {
    return [...DEFAULT_REFINE_ASSET_KEYS];
  }

  if (normalized === "all") {
    return ASSET_DEFINITIONS.map((asset) => asset.key);
  }

  const requested = normalized
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const validKeys = new Set(ASSET_DEFINITIONS.map((asset) => asset.key));
  return [...new Set(requested.filter((item) => validKeys.has(item)))];
}

export function resolveRefineSynthesisMode({ requestedMode = "auto", llmAvailable = false }) {
  const normalizedRequestedMode = normalizeValue(requestedMode, VALID_REFINE_SYNTHESIS_MODES, "auto");
  let resolvedMode = normalizedRequestedMode;

  if (resolvedMode === "auto") {
    resolvedMode = llmAvailable ? "llm" : "heuristic";
  }

  if (resolvedMode === "llm" && !llmAvailable) {
    throw new Error("LLM refinement was requested, but no compatible LLM configuration is available.");
  }

  return {
    requestedMode: normalizedRequestedMode,
    resolvedMode,
    llmAvailable,
    summary:
      resolvedMode === "llm"
        ? "Use an OpenAI-compatible LLM to tighten draft sections against the current source map."
        : "Use the built-in cleanup heuristics to tighten noisy draft sections."
  };
}

export async function refinePersona({
  personaDir,
  manifest,
  assetKeys = DEFAULT_REFINE_ASSET_KEYS,
  synthesisStrategy,
  llmProvider = null,
  llmConfig = {}
}) {
  const sourceCatalog = (await readJson(path.join(personaDir, "sources", "research.json"), [])) ?? [];
  const details = [];
  const warnings = [];
  const sourceById = new Map(sourceCatalog.map((source) => [source.id, source]));

  for (const assetKey of assetKeys) {
    const asset = ASSET_DEFINITIONS.find((item) => item.key === assetKey);
    if (!asset) {
      warnings.push(`Skipped unknown asset key: ${assetKey}`);
      continue;
    }

    const assetPath = path.join(personaDir, asset.fileName);
    const rawContent = await readText(assetPath);
    const document = parseAssetDocument(rawContent);
    const mergedSourceMap = buildSourceMap({ assetKey, document, sourceCatalog, sourceById });

    const refined =
      synthesisStrategy.resolvedMode === "llm"
        ? await refineAssetWithLlm({
            asset,
            personaName: manifest.name,
            aliases: manifest.aliases ?? [],
            document,
            sourceMap: mergedSourceMap,
            llmProvider,
            llmConfig
          })
        : refineAssetHeuristically({
            asset,
            document,
            sourceMap: mergedSourceMap
          });

    const nextDocument = renderAssetDocument({
      asset,
      personaName: manifest.name,
      purpose: document.purpose || asset.purpose,
      draftStatus: refined.draftStatus,
      synthesisProvider: refined.synthesisProvider,
      sections: refined.sections,
      sourceMap: mergedSourceMap,
      notes: refined.notes
    });

    await writeText(assetPath, nextDocument);
    manifest.assets[asset.key] = {
      ...manifest.assets[asset.key],
      path: asset.fileName,
      role: asset.role,
      sourceCount: countAssetSources(asset.key, sourceCatalog)
    };

    details.push(
      `Refined ${asset.fileName} with ${synthesisStrategy.resolvedMode} cleanup over ${mergedSourceMap.size} source references.`
    );
  }

  const historyEntry = {
    at: new Date().toISOString(),
    assets: assetKeys,
    synthesisMode: synthesisStrategy.resolvedMode,
    provider: synthesisStrategy.resolvedMode === "llm" ? llmProvider?.name ?? null : null,
    model: synthesisStrategy.resolvedMode === "llm" ? llmConfig.model ?? null : null
  };

  manifest.refinementHistory = [...(manifest.refinementHistory ?? []), historyEntry].slice(-20);
  manifest.nextActions = buildNextActionsForRefine({
    assetKeys,
    synthesisStrategy,
    hasSources: sourceCatalog.length > 0
  });

  return {
    ok: true,
    summary: `Refined ${assetKeys.length} asset${assetKeys.length === 1 ? "" : "s"} for ${manifest.name}.`,
    details,
    warnings
  };
}

function countAssetSources(assetKey, sourceCatalog) {
  return sourceCatalog.filter((source) => source.assetKeys?.includes(assetKey)).length;
}

function buildSourceMap({ assetKey, document, sourceCatalog, sourceById }) {
  const merged = new Map(document.sourceMap);
  const referencedSourceIds = new Set(collectDocumentSourceIds(document));

  for (const source of sourceCatalog) {
    if (source.assetKeys?.includes(assetKey)) {
      merged.set(source.id, {
        id: source.id,
        title: source.title,
        url: source.url,
        summary: source.summary ?? ""
      });
    }
  }

  for (const sourceId of referencedSourceIds) {
    if (merged.has(sourceId)) {
      continue;
    }

    const source = sourceById.get(sourceId);
    if (!source) {
      continue;
    }
    merged.set(source.id, {
      id: source.id,
      title: source.title,
      url: source.url,
      summary: source.summary ?? ""
    });
  }

  return merged;
}

function refineAssetHeuristically({ asset, document, sourceMap }) {
  const sections = new Map();

  for (const sectionName of asset.sections) {
    const current = document.sections.get(sectionName) ?? {
      synthesis: "",
      evidence: [],
      sourceIds: []
    };
    const sourceIds = [...new Set(current.sourceIds)].slice(0, 3);
    const evidence = chooseEvidence({
      evidence: current.evidence,
      sourceIds,
      sourceMap
    });

    const synthesis = cleanupSynthesis({
      sectionName,
      synthesis: current.synthesis,
      evidence
    });

    sections.set(sectionName, {
      synthesis,
      evidence,
      sourceIds
    });
  }

  return {
    sections,
    draftStatus:
      "Refined draft by heuristic cleanup from the existing draft and source map. Review before treating this persona asset as canonical.",
    synthesisProvider: null,
    notes: [
      "This asset was tightened section by section from the existing draft rather than regenerated from scratch.",
      "Keep the draft marker until a human or a later verified pass decides the asset is canonical."
    ]
  };
}

async function refineAssetWithLlm({
  asset,
  personaName,
  aliases = [],
  document,
  sourceMap,
  llmProvider,
  llmConfig = {}
}) {
  const sourcePackets = [...sourceMap.values()].slice(0, 8).map((source) => ({
    id: source.id,
    title: source.title,
    url: source.url ?? "",
    summary: trimExcerpt(source.summary ?? source.title ?? "", 900)
  }));
  const useChinese =
    containsCjk(personaName) ||
    [...document.sections.values()].some((section) => containsCjk(section.synthesis)) ||
    aliases.some((alias) => containsCjk(alias));

  const completion = await llmProvider.complete({
    model: llmConfig.model,
    temperature: llmConfig.temperature ?? 0.15,
    maxTokens: llmConfig.maxTokens ?? 2200,
    messages: [
      {
        role: "system",
        content: buildRefineSystemPrompt({ useChinese, hasSources: sourcePackets.length > 0 })
      },
      {
        role: "user",
        content: buildRefineUserPrompt({
          asset,
          personaName,
          aliases,
          document,
          sourcePackets,
          useChinese
        })
      }
    ]
  });

  const parsed = parseJsonPayload(completion.text);
  const sections = normalizeRefinedSections({
    asset,
    document,
    rawSections: parsed.sections ?? parsed,
    sourceMap
  });

  return {
    sections,
    draftStatus: `Refined draft by LLM from the existing draft${sourcePackets.length > 0 ? " and source map" : ""}. Review before treating this persona asset as canonical.`,
    synthesisProvider: `${completion.provider} (${completion.model})`,
    notes: [
      "This asset was refined section by section from the existing draft to reduce noise and over-literal phrasing.",
      sourcePackets.length > 0
        ? "The current source map was kept as the evidence boundary during refinement."
        : "No external source packets were available during refinement, so this remains a draft."
    ]
  };
}

function buildRefineSystemPrompt({ useChinese, hasSources }) {
  if (useChinese) {
    return [
      "You are refining a persona asset draft section by section.",
      "Keep the hard skeleton stable and remove noise, repetition, second-hand commentary, and over-literal stitched sentences.",
      "Do not invent anecdotes or claims.",
      hasSources
        ? "Use the current source map as the evidence boundary and only return real source ids."
        : "No external sources are available. Refine only from the current draft and leave evidence ids empty if unsure.",
      "Return JSON only."
    ].join(" ");
  }

  return [
    "You are refining a persona asset draft section by section.",
    "Keep the hard skeleton stable and remove noise, repetition, second-hand commentary, and over-literal stitched sentences.",
    "Do not invent anecdotes or claims.",
    hasSources
      ? "Use the current source map as the evidence boundary and return only real source ids."
      : "No external sources are available. Refine only from the current draft and leave evidence ids empty if unsure.",
    "Return JSON only."
  ].join(" ");
}

function buildRefineUserPrompt({ asset, personaName, aliases, document, sourcePackets, useChinese }) {
  const currentSections = asset.sections
    .map((sectionName) => {
      const section = document.sections.get(sectionName) ?? {
        synthesis: "",
        evidence: []
      };

      return [
        `## ${sectionName}`,
        "Current synthesis:",
        section.synthesis || "(empty)",
        "",
        "Current evidence:",
        ...(section.evidence.length > 0 ? section.evidence.map((item) => `- ${item}`) : ["- (none)"])
      ].join("\n");
    })
    .join("\n\n");

  const sourceBlock =
    sourcePackets.length === 0
      ? "No external source packets are available."
      : sourcePackets
          .map(
            (source) =>
              `${source.id}\nTitle: ${source.title}\nURL: ${source.url}\nSummary:\n${source.summary}`
          )
          .join("\n\n---\n\n");

  const aliasLine = aliases.length > 0 ? aliases.join(", ") : "None";

  if (useChinese) {
    return [
      `Persona: ${personaName}`,
      `Aliases: ${aliasLine}`,
      `Asset: ${asset.title}`,
      `Purpose: ${document.purpose || asset.purpose}`,
      "",
      "Refine each section into one dense paragraph of 2-4 sentences.",
      "Keep what is stable, cut noise, and do not overclaim.",
      'Return JSON in exactly this shape: { "sections": { "Section Name": { "synthesis": "...", "evidenceIds": ["S1","S2"] } } }',
      "",
      "Current draft:",
      currentSections,
      "",
      "Source packets:",
      sourceBlock
    ].join("\n");
  }

  return [
    `Persona: ${personaName}`,
    `Aliases: ${aliasLine}`,
    `Asset: ${asset.title}`,
    `Purpose: ${document.purpose || asset.purpose}`,
    "",
    "Refine each section into one dense paragraph of 2-4 sentences.",
    "Keep what is stable, cut noise, and do not overclaim.",
    'Return JSON in exactly this shape: { "sections": { "Section Name": { "synthesis": "...", "evidenceIds": ["S1","S2"] } } }',
    "",
    "Current draft:",
    currentSections,
    "",
    "Source packets:",
    sourceBlock
  ].join("\n");
}

function normalizeRefinedSections({ asset, document, rawSections, sourceMap }) {
  const validSourceIds = new Set(sourceMap.keys());
  const sections = new Map();

  for (const sectionName of asset.sections) {
    const previous = document.sections.get(sectionName) ?? {
      synthesis: "",
      evidence: [],
      sourceIds: []
    };
    const payload = rawSections?.[sectionName] ?? {};
    const synthesis = normalizeParagraph(payload.synthesis) || cleanupSynthesis({
      sectionName,
      synthesis: previous.synthesis,
      evidence: previous.evidence
    });
    const sourceIds = Array.isArray(payload.evidenceIds)
      ? [...new Set(payload.evidenceIds.filter((id) => validSourceIds.has(id)))]
      : [...new Set(previous.sourceIds.filter((id) => validSourceIds.has(id)))];
    const evidence = chooseEvidence({
      evidence: previous.evidence,
      sourceIds,
      sourceMap
    });

    sections.set(sectionName, {
      synthesis,
      evidence,
      sourceIds
    });
  }

  return sections;
}

function chooseEvidence({ evidence, sourceIds, sourceMap }) {
  const kept = [];
  const seen = new Set();

  for (const item of evidence ?? []) {
    const sourceId = extractSourceIds(item)[0];
    if (sourceId && sourceIds.length > 0 && !sourceIds.includes(sourceId)) {
      continue;
    }

    const cleaned = String(item).trim();
    if (!cleaned) {
      continue;
    }
    const fingerprint = cleaned.toLowerCase();
    if (seen.has(fingerprint)) {
      continue;
    }
    seen.add(fingerprint);
    kept.push(cleaned);
  }

  for (const sourceId of sourceIds) {
    const source = sourceMap.get(sourceId);
    if (!source) {
      continue;
    }
    const fallback = `${source.title} [${source.id}]`;
    if (seen.has(fallback.toLowerCase())) {
      continue;
    }
    seen.add(fallback.toLowerCase());
    kept.push(fallback);
  }

  return kept.slice(0, 4);
}

function cleanupSynthesis({ sectionName, synthesis, evidence }) {
  const cleaned = normalizeParagraph(String(synthesis ?? ""));
  const usableSentences = splitIntoSentences(cleaned).filter(isUsableSentence).slice(0, 4);

  if (usableSentences.length >= 2) {
    return normalizeParagraph(usableSentences.join(" "));
  }
  if (usableSentences.length >= 1 && cleaned.length >= 80) {
    return normalizeParagraph(usableSentences.join(" "));
  }

  const evidenceSentences = evidence
    .map((item) => stripSourceMarkers(item))
    .map((item) => normalizeParagraph(item))
    .flatMap((item) => splitIntoSentences(item))
    .filter(isUsableSentence)
    .slice(0, 3);

  if (evidenceSentences.length === 0) {
    return cleaned || "Current synthesis remains too thin and should be reviewed manually before it becomes stable persona canon.";
  }

  const useChinese = containsCjk(`${cleaned} ${evidenceSentences.join(" ")}`);
  const lead = useChinese ? GENERIC_SECTION_LEADS_ZH[sectionName] : GENERIC_SECTION_LEADS[sectionName];
  if (lead) {
    return normalizeParagraph(
      useChinese
        ? `${lead}${evidenceSentences.join(" ")}`
        : `${lead} ${lowercaseFirst(evidenceSentences[0])} ${evidenceSentences.slice(1).join(" ")}`
    );
  }

  return normalizeParagraph(evidenceSentences.join(" "));
}

function buildNextActionsForRefine({ assetKeys, synthesisStrategy, hasSources }) {
  const actions = [
    `Review the refined sections for ${assetKeys.join(", ")} and keep only claims that deserve long-lived persona status.`,
    "Run validate to recompute maturity after refinement."
  ];

  if (!hasSources) {
    actions.push("If you need traceability later, rerun extract with --strategy hybrid --resume before treating the draft as canonical.");
  } else if (synthesisStrategy.resolvedMode !== "llm") {
    actions.push("If an LLM provider becomes available later, rerun refine with --synthesis llm for a denser cleanup pass.");
  }

  actions.push("Run compile once the persona is marked compilable.");
  return actions;
}

function parseJsonPayload(text) {
  const trimmed = String(text ?? "").trim();
  const unfenced = trimmed.replace(/^```json/i, "").replace(/^```/i, "").replace(/```$/i, "").trim();

  try {
    return JSON.parse(unfenced);
  } catch {
    const firstBrace = unfenced.indexOf("{");
    const lastBrace = unfenced.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error("LLM refinement did not return parseable JSON.");
    }
    return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
  }
}

function extractSourceIds(content) {
  const matches = String(content ?? "").match(/\bS\d+\b/g);
  return matches ? [...new Set(matches)] : [];
}

function stripSourceMarkers(content) {
  return String(content ?? "")
    .replace(/\[(S\d+)\]/g, "")
    .replace(/^(S\d+):\s*/i, "")
    .trim();
}

function splitIntoSentences(content) {
  return String(content ?? "")
    .split(/(?<=[.!?。！？])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function isUsableSentence(sentence) {
  const normalized = String(sentence ?? "").trim();
  if (normalized.length < 24 || normalized.length > 560) {
    return false;
  }
  if (SENTENCE_NOISE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return false;
  }
  const digitCount = (normalized.match(/\d/g) || []).length;
  if (digitCount > 20) {
    return false;
  }
  return true;
}

function normalizeParagraph(content) {
  let normalized = String(content ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\n+/g, " ")
    .trim();

  for (const pattern of RUNTIME_NOISE_PATTERNS) {
    normalized = normalized.replace(pattern, "").trim();
  }

  normalized = normalized
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();

  return normalized;
}

function lowercaseFirst(content) {
  const value = String(content ?? "").trim();
  if (!value) {
    return value;
  }
  return `${value.slice(0, 1).toLowerCase()}${value.slice(1)}`;
}

function normalizeValue(value, allowedValues, fallback) {
  const normalized = String(value ?? fallback)
    .trim()
    .toLowerCase();

  return allowedValues.has(normalized) ? normalized : fallback;
}
