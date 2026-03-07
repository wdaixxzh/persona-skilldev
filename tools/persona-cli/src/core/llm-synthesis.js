import { containsCjk, trimExcerpt } from "./utils.js";

export async function synthesizeAssetWithLlm({
  asset,
  personaName,
  aliases = [],
  strategy,
  results = [],
  sourceIdByUrl,
  llmProvider,
  llmConfig = {}
}) {
  const sourcePackets = buildSourcePackets(results, sourceIdByUrl);
  const useChinese =
    containsCjk(personaName) || sourcePackets.some((packet) => containsCjk(packet.summary));

  const completion = await llmProvider.complete({
    model: llmConfig.model,
    temperature: llmConfig.temperature ?? 0.2,
    maxTokens: llmConfig.maxTokens ?? 2600,
    messages: [
      {
        role: "system",
        content: buildSystemPrompt({ useChinese, strategy, hasSources: sourcePackets.length > 0 })
      },
      {
        role: "user",
        content: buildUserPrompt({
          asset,
          personaName,
          aliases,
          sourcePackets,
          strategy,
          useChinese
        })
      }
    ]
  });

  const parsed = parseJsonPayload(completion.text);
  const sections = normalizeSections(asset.sections, parsed.sections ?? parsed, sourcePackets);

  return renderLlmDraft({
    asset,
    personaName,
    sections,
    sourcePackets,
    completion,
    strategy,
    useChinese
  });
}

function buildSourcePackets(results, sourceIdByUrl) {
  return results.slice(0, 5).map((result) => {
    const sourceId = sourceIdByUrl.get(result.canonicalUrl ?? result.url) ?? "S?";
    return {
      id: sourceId,
      title: result.title ?? "Untitled",
      url: result.url,
      summary: trimExcerpt(
        [result.summary, result.snippet, normalizeRawExcerpt(result.rawContent)].filter(Boolean).join("\n\n"),
        1600
      )
    };
  });
}

function buildSystemPrompt({ useChinese, strategy, hasSources }) {
  if (useChinese) {
    return [
      "你是一个严谨的人格资产综合器，不是闲聊助手。",
      "你的任务是把人物材料压缩成可执行的人格资产，而不是写传记或写论文。",
      "保持“硬骨架稳定，软组织有温度”。不要为了文采编造细节。",
      hasSources
        ? "如果提供了来源，请只根据来源进行综合，并在证据映射里只返回真实出现过的来源编号。"
        : "如果没有提供来源，请只使用高置信度、广为人知的稳定世界知识；不确定的细节宁可省略。",
      strategy.resolvedMode === "model-first"
        ? "当前是 model-first 路径，优先形成可靠初稿，不要假装已经完成检索验证。"
        : "当前有检索材料，优先做去噪和高密度综合，不要机械拼接原句。",
      "只输出 JSON，不要加解释，不要加 markdown 代码块。"
    ].join(" ");
  }

  return [
    "You are a rigorous persona-asset synthesizer, not a chatbot.",
    "Compress materials into executable persona constraints rather than biography or literary prose.",
    "Keep the hard skeleton stable and the soft tissue warm without inventing detail.",
    hasSources
      ? "If sources are provided, synthesize only from them and return only real source ids in the evidence map."
      : "If no sources are provided, use only high-confidence stable world knowledge and omit uncertain detail.",
    strategy.resolvedMode === "model-first"
      ? "This is a model-first route: produce a reliable first draft without pretending research verification already happened."
      : "This run includes research material: denoise it and synthesize rather than stitching quotes together.",
    "Return JSON only, with no markdown fences or explanation."
  ].join(" ");
}

function buildUserPrompt({ asset, personaName, aliases, sourcePackets, strategy, useChinese }) {
  const sectionList = asset.sections.map((section) => `- ${section}`).join("\n");
  const aliasLine = aliases.length > 0 ? aliases.join(", ") : "None";
  const sourceBlock =
    sourcePackets.length === 0
      ? useChinese
        ? "无外部来源。请只依赖高置信度世界知识。"
        : "No external sources. Use only high-confidence world knowledge."
      : sourcePackets
          .map(
            (packet) =>
              `${packet.id}\nTitle: ${packet.title}\nURL: ${packet.url}\nSummary:\n${packet.summary}`
          )
          .join("\n\n---\n\n");

  if (useChinese) {
    return [
      `Persona: ${personaName}`,
      `Aliases: ${aliasLine}`,
      `Asset: ${asset.title}`,
      `Purpose: ${asset.purpose}`,
      `Extraction strategy: ${strategy.resolvedMode}`,
      "",
      "请为下面每个 section 生成 1 段高密度综合，每段 2-4 句，聚焦稳定模式，不要空话。",
      "如果没有足够把握，就明确写成暂定判断，不要编造。",
      "返回 JSON，格式必须是：",
      '{ "sections": { "Section Name": { "synthesis": "...", "evidenceIds": ["S1","S2"] } } }',
      "如果没有外部来源，evidenceIds 返回空数组。",
      "",
      "Sections:",
      sectionList,
      "",
      "Sources:",
      sourceBlock
    ].join("\n");
  }

  return [
    `Persona: ${personaName}`,
    `Aliases: ${aliasLine}`,
    `Asset: ${asset.title}`,
    `Purpose: ${asset.purpose}`,
    `Extraction strategy: ${strategy.resolvedMode}`,
    "",
    "Write one dense synthesis paragraph for each section. Each paragraph should be 2-4 sentences and focus on stable patterns rather than filler.",
    "If confidence is low, mark the claim as provisional instead of inventing detail.",
    'Return JSON in exactly this shape: { "sections": { "Section Name": { "synthesis": "...", "evidenceIds": ["S1","S2"] } } }',
    "If no external sources were provided, return empty evidenceIds arrays.",
    "",
    "Sections:",
    sectionList,
    "",
    "Sources:",
    sourceBlock
  ].join("\n");
}

function renderLlmDraft({
  asset,
  personaName,
  sections,
  sourcePackets,
  completion,
  strategy,
  useChinese
}) {
  const sourceById = new Map(sourcePackets.map((packet) => [packet.id, packet]));
  const lines = [
    `# ${asset.title}: ${personaName}`,
    "",
    `> Purpose: ${asset.purpose}`,
    `> Draft status: Auto-synthesized by LLM from ${
      sourcePackets.length > 0 ? "research-backed material" : "stable world knowledge"
    }. Review and refine before treating this persona asset as canonical.`,
    `> Synthesis provider: ${completion.provider} (${completion.model})`,
    ""
  ];

  const usedSourceIds = new Set();
  for (const section of asset.sections) {
    const payload = sections.get(section) ?? {
      synthesis: fallbackSynthesis(useChinese),
      evidenceIds: []
    };

    lines.push(`## ${section}`);
    lines.push(payload.synthesis);
    lines.push("");
    lines.push("### Evidence");
    lines.push("");

    if (payload.evidenceIds.length === 0) {
      lines.push(
        sourcePackets.length === 0
          ? useChinese
            ? "- 本节没有外部来源，属于 model-first 初稿。"
            : "- No external sources were used for this section; it is a model-first draft."
          : useChinese
            ? "- 模型没有返回明确的来源映射，需人工复核。"
            : "- The model did not return explicit source mapping for this section. Review manually."
      );
      lines.push("");
      continue;
    }

    for (const sourceId of payload.evidenceIds) {
      const source = sourceById.get(sourceId);
      if (!source) {
        continue;
      }

      usedSourceIds.add(sourceId);
      lines.push(`- ${sourceId}: ${source.title}`);
    }
    lines.push("");
  }

  if (sourcePackets.length > 0) {
    lines.push("## Source Map");
    lines.push("");

    for (const sourceId of usedSourceIds) {
      const source = sourceById.get(sourceId);
      if (!source) {
        continue;
      }
      lines.push(`- ${source.id}: ${source.title}`);
      lines.push(`  - URL: ${source.url}`);
      lines.push("");
    }
  }

  lines.push("## Synthesis Notes");
  lines.push("");
  lines.push(
    strategy.resolvedMode === "model-first"
      ? useChinese
        ? "- 这是 model-first 路径的初稿，适合快速成形，不等于已完成外部验证。"
        : "- This is a model-first first draft. It is useful for rapid shaping, but not yet externally verified."
      : useChinese
        ? "- 这是带研究材料的 LLM 综合稿，仍应人工检查是否有过度泛化。"
        : "- This is an LLM synthesis over research material and still needs a manual check for overreach."
  );
  lines.push("");

  return `${lines.join("\n").trim()}\n`;
}

function normalizeSections(sectionNames, rawSections, sourcePackets) {
  const validSourceIds = new Set(sourcePackets.map((packet) => packet.id));
  const sections = new Map();

  for (const sectionName of sectionNames) {
    const payload = rawSections?.[sectionName] ?? {};
    const synthesis = normalizeSynthesis(payload.synthesis);
    const evidenceIds = Array.isArray(payload.evidenceIds)
      ? payload.evidenceIds.filter((id) => validSourceIds.has(id))
      : [];

    sections.set(sectionName, {
      synthesis,
      evidenceIds
    });
  }

  return sections;
}

function normalizeSynthesis(value) {
  const text = String(value ?? "")
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  return text || "Current synthesis is still too thin to be trusted without manual refinement.";
}

function parseJsonPayload(text) {
  const trimmed = String(text ?? "").trim();
  const fenced = trimmed.replace(/^```json/i, "").replace(/^```/i, "").replace(/```$/i, "").trim();

  try {
    return JSON.parse(fenced);
  } catch {
    const firstBrace = fenced.indexOf("{");
    const lastBrace = fenced.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error("LLM synthesis did not return parseable JSON.");
    }

    return JSON.parse(fenced.slice(firstBrace, lastBrace + 1));
  }
}

function normalizeRawExcerpt(content) {
  return String(content ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function fallbackSynthesis(useChinese) {
  return useChinese
    ? "当前综合仍然偏薄，需要人工复核后才能作为稳定人格资产使用。"
    : "Current synthesis remains too thin and should be reviewed manually before it becomes stable persona canon.";
}
