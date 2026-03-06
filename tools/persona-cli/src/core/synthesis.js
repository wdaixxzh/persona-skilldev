import { renderAssetTemplate } from "./assets.js";

const SECTION_KEYWORDS = {
  biography: {
    "Formation Arc": ["born", "child", "childhood", "family", "raised", "early", "mother", "father"],
    "Turning Points": ["met", "introduced", "published", "translated", "became", "mentor", "1843"],
    "Recurring Wounds And Sources Of Pride": [
      "fear",
      "illness",
      "pride",
      "legacy",
      "fascinated",
      "renowned",
      "programmer"
    ],
    "Enduring Interpretation Of Experience": [
      "believed",
      "described",
      "imagined",
      "wrote",
      "saw",
      "predicted",
      "thought"
    ]
  },
  library: {
    "Core Influences": ["mentor", "influenced", "friend", "teacher", "somerville", "babbage", "book"],
    "Mental Models": [
      "mathematics",
      "science",
      "logic",
      "machine",
      "patterns",
      "analytical",
      "reason"
    ],
    "Recurring References": ["quote", "wrote", "said", "called", "described", "poetical"],
    "Ideas Rejected Or Distrusted": ["against", "rejected", "distrust", "fear", "not", "rather than"]
  },
  sensory_bias: {
    "Attention Bias": ["noticed", "fascinated", "interested", "patterns", "machine", "mathematics"],
    "Comfort And Sanctuary": ["comfort", "enjoyed", "friend", "poetry", "science", "home", "music"],
    "Disgust And Aversion": ["hate", "dislike", "fear", "terrified", "aversion", "against"],
    "Emotional Texture": ["imagination", "poetical", "fascinated", "ambition", "focus", "discipline"]
  },
  logic_patterns: {
    "Speaking Rhythm": ["wrote", "described", "called", "quote", "poetical", "patterns"],
    "Decision Algorithm": ["plan", "calculate", "method", "logic", "reason", "machine", "program"],
    "Persuasion Style": ["argued", "explained", "translated", "annotate", "notes", "described"],
    "Language Fingerprints": ["\"", "weaves", "flowers", "leaves", "poetical", "metaphor"]
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": ["valued", "preferred", "excelled", "insisted", "science", "mathematics"],
    "Conflict Rules": ["but", "despite", "however", "between", "while", "although"],
    "Acceptable Costs": ["continued", "despite", "mother", "children", "work", "discipline"],
    "Defaults Under Uncertainty": ["imagined", "predicted", "believed", "suggested", "could", "might"]
  }
};

export function synthesizeAssetDraft({ asset, personaName, results, sourceIdByUrl }) {
  if (!results || results.length === 0) {
    return renderAssetTemplate(asset, personaName);
  }

  const signals = collectSignals(results, sourceIdByUrl);
  if (signals.length === 0) {
    return renderAssetTemplate(asset, personaName, results);
  }

  const lines = [
    `# ${asset.title}: ${personaName}`,
    "",
    `> Purpose: ${asset.purpose}`,
    "> Draft status: Auto-synthesized from research results. Review and refine before treating this persona asset as canonical.",
    ""
  ];

  for (const section of asset.sections) {
    const sectionSignals = selectSectionSignals({
      assetKey: asset.key,
      section,
      signals
    });

    lines.push(`## ${section}`);
    lines.push(buildSectionLead(asset.key, section, sectionSignals));
    lines.push("");

    if (sectionSignals.length === 0) {
      lines.push("- No clear source-backed signal surfaced yet.");
      lines.push("");
      continue;
    }

    for (const signal of sectionSignals) {
      lines.push(`- ${signal.text} [${signal.sourceId}]`);
    }
    lines.push("");
  }

  lines.push("## Source Map");
  lines.push("");

  const usedSourceIds = new Set();
  for (const signal of signals) {
    if (usedSourceIds.has(signal.sourceId)) {
      continue;
    }
    usedSourceIds.add(signal.sourceId);
    lines.push(`- ${signal.sourceId}: ${signal.title}`);
    lines.push(`  - URL: ${signal.url}`);
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

function collectSignals(results, sourceIdByUrl) {
  const seen = new Set();
  const signals = [];

  for (const result of results) {
    const sourceId = sourceIdByUrl.get(result.url) ?? "S?";
    const candidateSentences = splitIntoSentences([result.summary, result.snippet].filter(Boolean).join(" "));

    for (const sentence of candidateSentences) {
      const cleaned = cleanSignal(sentence);
      if (!cleaned) {
        continue;
      }

      const fingerprint = cleaned.toLowerCase();
      if (seen.has(fingerprint)) {
        continue;
      }

      seen.add(fingerprint);
      signals.push({
        text: cleaned,
        sourceId,
        title: result.title,
        url: result.url
      });
    }
  }

  return signals;
}

function splitIntoSentences(content) {
  return String(content)
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function cleanSignal(sentence) {
  const cleaned = sentence
    .replace(/^#+\s*/g, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/^[A-Z][^a-z]{2,}\s+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 45 || cleaned.length > 280) {
    return null;
  }

  if (/logo|home|copyright|quick facts|sign up|newsletter|#\w+/i.test(cleaned)) {
    return null;
  }

  if (/^[A-Z]\s[A-Z]\s|cambridge mass|hamden|u\.s\. department of defense/i.test(cleaned)) {
    return null;
  }

  return cleaned;
}

function selectSectionSignals({ assetKey, section, signals }) {
  const keywords = SECTION_KEYWORDS[assetKey]?.[section] ?? [];
  const ranked = signals
    .map((signal) => ({
      ...signal,
      score: scoreSignal(signal.text, keywords, section)
    }))
    .sort((left, right) => right.score - left.score || left.text.length - right.text.length);

  const selected = [];
  const usedSources = new Set();

  for (const signal of ranked) {
    if (selected.length >= 3) {
      break;
    }

    if (signal.score <= 0 && selected.length > 0) {
      continue;
    }

    if (usedSources.has(signal.sourceId) && selected.length >= 2) {
      continue;
    }

    selected.push(signal);
    usedSources.add(signal.sourceId);
  }

  return selected;
}

function scoreSignal(text, keywords, section) {
  const lower = text.toLowerCase();
  let score = 0;

  for (const keyword of keywords) {
    if (lower.includes(keyword)) {
      score += 3;
    }
  }

  if (section === "Language Fingerprints" && /".+?"|'.+?'/g.test(text)) {
    score += 3;
  }

  if (/ada|lovelace|babbage/.test(lower)) {
    score += 1;
  }

  return score;
}

function buildSectionLead(assetKey, section, sectionSignals) {
  if (sectionSignals.length === 0) {
    return "Current research does not yet provide a reliable first-pass synthesis for this section.";
  }

  const assetTone = {
    biography: "Current source patterns suggest this part of the formation story should be anchored in the signals below.",
    library: "Current source patterns suggest these are the strongest intellectual anchors to refine into a stable skeleton.",
    sensory_bias: "Current source patterns hint at the following attention and emotional texture.",
    logic_patterns: "Current source patterns suggest the following habits in reasoning and expression.",
    values_and_tradeoffs:
      "Current source patterns suggest these are the most useful value and tradeoff signals to harden into stable constraints."
  };

  return assetTone[assetKey] ??
    "Current source patterns suggest this section should be refined from the signals below.";
}
