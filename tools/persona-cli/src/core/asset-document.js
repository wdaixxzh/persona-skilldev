import { normalizeWhitespace } from "./utils.js";

const AUXILIARY_SECTIONS = new Set(["Source Map", "Synthesis Notes", "Seed Signals"]);

export function parseAssetDocument(content) {
  const normalized = normalizeWhitespace(content).trim();
  const title = matchLine(normalized, /^#\s+(.+)$/im);
  const purpose = matchLine(normalized, /^>\s*Purpose:\s*(.+)$/im) ?? "";
  const draftStatus = matchLine(normalized, /^>\s*Draft status:\s*(.+)$/im) ?? null;
  const synthesisProvider = matchLine(normalized, /^>\s*Synthesis provider:\s*(.+)$/im) ?? null;

  const sections = new Map();
  const sourceMap = new Map();
  const notes = [];
  const seedSignals = [];

  const headings = [...normalized.matchAll(/^##\s+(.+)$/gm)].map((match) => ({
    name: match[1].trim(),
    index: match.index,
    endOfHeading: match.index + match[0].length
  }));

  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index];
    const nextHeading = headings[index + 1];
    const block = normalized
      .slice(heading.endOfHeading, nextHeading?.index ?? normalized.length)
      .trim();

    if (heading.name === "Source Map") {
      for (const item of parseBulletItems(block)) {
        const source = parseSourceMapItem(item);
        if (source) {
          sourceMap.set(source.id, source);
        }
      }
      continue;
    }

    if (heading.name === "Synthesis Notes") {
      notes.push(...parseBulletItems(block).map((item) => item.replace(/^- /, "").trim()).filter(Boolean));
      continue;
    }

    if (heading.name === "Seed Signals") {
      seedSignals.push(...parseBulletItems(block));
      continue;
    }

    const parsedSection = parseSectionBlock(block);
    sections.set(heading.name, parsedSection);
  }

  return {
    title,
    purpose,
    draftStatus,
    synthesisProvider,
    sections,
    sourceMap,
    notes,
    seedSignals,
    auxiliarySections: AUXILIARY_SECTIONS
  };
}

export function renderAssetDocument({
  asset,
  personaName,
  purpose = asset.purpose,
  draftStatus = null,
  synthesisProvider = null,
  sections = new Map(),
  sourceMap = new Map(),
  notes = []
}) {
  const lines = [`# ${asset.title}: ${personaName}`, "", `> Purpose: ${purpose}`];

  if (draftStatus) {
    lines.push(`> Draft status: ${draftStatus}`);
  }
  if (synthesisProvider) {
    lines.push(`> Synthesis provider: ${synthesisProvider}`);
  }
  lines.push("");

  const usedSourceIds = new Set();
  for (const sectionName of asset.sections) {
    const section = sections.get(sectionName) ?? {
      synthesis: "",
      evidence: [],
      sourceIds: []
    };

    lines.push(`## ${sectionName}`);
    lines.push(
      section.synthesis?.trim() ||
        "Current synthesis remains too thin and should be reviewed manually before it becomes stable persona canon."
    );
    lines.push("");
    lines.push("### Evidence");
    lines.push("");

    const evidence = normalizeEvidence(section.evidence, section.sourceIds, sourceMap);
    if (evidence.length === 0) {
      lines.push("- No explicit evidence mapping was retained after refinement.");
    } else {
      for (const item of evidence) {
        lines.push(`- ${item}`);
        for (const sourceId of extractSourceIds(item)) {
          usedSourceIds.add(sourceId);
        }
      }
    }
    lines.push("");
  }

  if (usedSourceIds.size > 0) {
    lines.push("## Source Map");
    lines.push("");

    for (const sourceId of usedSourceIds) {
      const source = sourceMap.get(sourceId);
      if (!source) {
        continue;
      }
      lines.push(`- ${source.id}: ${source.title}`);
      if (source.url) {
        lines.push(`  - URL: ${source.url}`);
      }
      lines.push("");
    }
  }

  if (notes.length > 0) {
    lines.push("## Synthesis Notes");
    lines.push("");
    for (const note of notes) {
      lines.push(`- ${note}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

export function collectDocumentSourceIds(document) {
  const sourceIds = new Set(document.sourceMap.keys());

  for (const section of document.sections.values()) {
    for (const sourceId of section.sourceIds ?? []) {
      sourceIds.add(sourceId);
    }
  }

  return [...sourceIds];
}

function parseSectionBlock(block) {
  const evidenceMatch = block.match(/^###\s+Evidence\s*$/m);
  const synthesis = evidenceMatch ? block.slice(0, evidenceMatch.index).trim() : block.trim();
  const evidenceBlock = evidenceMatch
    ? block.slice(evidenceMatch.index + evidenceMatch[0].length).trim()
    : "";
  const evidence = parseBulletItems(evidenceBlock).map((item) => item.replace(/^- /, "").trim());
  const sourceIds = [...new Set(evidence.flatMap((item) => extractSourceIds(item)))];

  return {
    synthesis,
    evidence,
    sourceIds
  };
}

function parseSourceMapItem(item) {
  const [firstLine, ...restLines] = item.split("\n").map((line) => line.trim()).filter(Boolean);
  if (!firstLine) {
    return null;
  }

  const match = firstLine.match(/^(S\d+):\s*(.+)$/i);
  if (!match) {
    return null;
  }

  const url = restLines
    .map((line) => line.replace(/^- /, "").trim())
    .find((line) => /^URL:\s*/i.test(line))
    ?.replace(/^URL:\s*/i, "")
    .trim();

  return {
    id: match[1],
    title: match[2].trim(),
    url: url ?? null
  };
}

function parseBulletItems(block) {
  const lines = String(block ?? "").split("\n");
  const items = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      continue;
    }

    if (/^- /.test(line)) {
      if (current) {
        items.push(current.trim());
      }
      current = line.slice(2).trim();
      continue;
    }

    if (current) {
      current = `${current}\n${line.trim()}`;
    }
  }

  if (current) {
    items.push(current.trim());
  }

  return items;
}

function normalizeEvidence(evidence, sourceIds, sourceMap) {
  const normalized = [];
  const seen = new Set();
  const coveredSourceIds = new Set();

  for (const item of evidence ?? []) {
    const cleaned = String(item).trim();
    if (!cleaned) {
      continue;
    }
    if (seen.has(cleaned.toLowerCase())) {
      continue;
    }
    seen.add(cleaned.toLowerCase());
    normalized.push(cleaned);
    for (const sourceId of extractSourceIds(cleaned)) {
      coveredSourceIds.add(sourceId);
    }
  }

  for (const sourceId of sourceIds ?? []) {
    if (coveredSourceIds.has(sourceId)) {
      continue;
    }
    const source = sourceMap.get(sourceId);
    if (!source) {
      continue;
    }

    const fallback = `${source.title} [${source.id}]`;
    if (seen.has(fallback.toLowerCase())) {
      continue;
    }
    seen.add(fallback.toLowerCase());
    normalized.push(fallback);
  }

  return normalized.slice(0, 4);
}

function extractSourceIds(content) {
  const matches = String(content ?? "").match(/\bS\d+\b/g);
  return matches ? [...new Set(matches)] : [];
}

function matchLine(content, pattern) {
  const match = String(content ?? "").match(pattern);
  return match?.[1]?.trim() ?? null;
}
