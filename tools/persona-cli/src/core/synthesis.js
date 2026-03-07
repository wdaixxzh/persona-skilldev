import { renderAssetTemplate } from "./assets.js";
import { containsCjk } from "./utils.js";

const SECTION_KEYWORDS = {
  biography: {
    "Formation Arc": ["born", "child", "childhood", "family", "raised", "early", "mother", "father"],
    "Turning Points": ["met", "introduced", "published", "translated", "became", "mentor", "notes"],
    "Recurring Wounds And Sources Of Pride": [
      "fear",
      "illness",
      "pride",
      "legacy",
      "fascinated",
      "renowned",
      "programmer",
      "debt",
      "scandal"
    ],
    "Enduring Interpretation Of Experience": [
      "believed",
      "described",
      "imagined",
      "wrote",
      "predicted",
      "thought",
      "science",
      "patterns"
    ]
  },
  library: {
    "Core Influences": ["mentor", "influenced", "friend", "teacher", "somerville", "babbage", "books"],
    "Mental Models": [
      "mathematics",
      "science",
      "logic",
      "machine",
      "patterns",
      "analytical",
      "reason",
      "symbolic"
    ],
    "Recurring References": ["wrote", "said", "called", "described", "poetical", "letters", "notes"],
    "Ideas Rejected Or Distrusted": [
      "fear",
      "control",
      "erratic",
      "haphazard",
      "not",
      "rather than"
    ]
  },
  sensory_bias: {
    "Attention Bias": ["noticed", "fascinated", "interested", "patterns", "machine", "mathematics"],
    "Comfort And Sanctuary": ["music", "poetry", "science", "friend", "study", "mentor"],
    "Disgust And Aversion": ["fear", "erratic", "haphazard", "chaos", "against", "doubt"],
    "Emotional Texture": ["imagination", "poetical", "fascinated", "ambition", "focus", "discipline", "restless"]
  },
  logic_patterns: {
    "Speaking Rhythm": ["wrote", "described", "letters", "notes", "poetical", "patterns"],
    "Decision Algorithm": ["plan", "calculate", "method", "logic", "reason", "machine", "program"],
    "Persuasion Style": ["argued", "explained", "translated", "annotate", "notes", "described"],
    "Language Fingerprints": ["poetical", "patterns", "science", "engine", "quote", "metaphor"]
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": ["truth", "science", "mathematics", "imagination", "discipline", "ambition"],
    "Conflict Rules": ["but", "despite", "however", "between", "while", "although", "truth", "fame"],
    "Acceptable Costs": ["continued", "despite", "mother", "children", "work", "discipline", "debt"],
    "Defaults Under Uncertainty": ["imagined", "predicted", "believed", "suggested", "could", "might"]
  }
};

const THEME_DEFINITIONS = {
  family_fracture: {
    keywords: ["father left", "left the family", "separation", "custody", "never saw her father", "mother"],
    claim:
      "Early formation is repeatedly framed by family rupture and maternal control, which makes discipline feel like a shield rather than a simple preference."
  },
  disciplined_upbringing: {
    keywords: ["tutors", "math and science", "studies", "discipline", "work hard", "mathematics"],
    claim:
      "The persona is shaped by deliberate training, suggesting a mind that treats rigor as something cultivated through pressure and repetition."
  },
  mentor_bridge: {
    keywords: ["mentor", "introduced", "friend", "babbage", "somerville", "correspondence"],
    claim:
      "Key mentor relationships appear to bridge private curiosity into serious intellectual work, which means the persona often grows through demanding dialogue rather than isolated inspiration."
  },
  imaginative_rigor: {
    keywords: ["imagination", "poetical", "science", "metaphor", "poetry", "patterns"],
    claim:
      "A recurring pattern is the refusal to separate rigor from imagination, so analysis is treated as something that should still carry metaphor, pattern, and possibility."
  },
  machine_vision: {
    keywords: ["analytical engine", "difference engine", "machine", "program", "bernoulli", "notes"],
    claim:
      "The persona repeatedly interprets machines as symbolic systems rather than mere tools, which points to a habit of seeing structure, abstraction, and future possibility inside technical artifacts."
  },
  methodical_inquiry: {
    keywords: ["plan", "calculate", "method", "analysis", "study", "logic", "reason"],
    claim:
      "The working method is not impulsive; it leans toward structured inquiry, explicit steps, and turning fascination into a plan that can be tested."
  },
  truth_vs_fame: {
    keywords: ["truth", "fame", "glory", "ambition", "principle", "honours"],
    claim:
      "The value system appears to wrestle with ambition without surrendering to it, so recognition matters but should not outrank truth, seriousness, or intellectual integrity."
  },
  persistence_under_constraint: {
    keywords: ["despite", "children", "household", "illness", "debt", "continued", "work with babbage"],
    claim:
      "Sources repeatedly show work continuing under pressure, which suggests a willingness to pay in comfort, stability, or ease if the intellectual project still feels alive."
  },
  restless_drive: {
    keywords: ["insatiable", "restless", "genius", "passion", "fascinated", "ambition"],
    claim:
      "The emotional tone carries hunger and restlessness, as if ordinary pace is rarely enough once the persona sees a serious line of inquiry."
  },
  symbolic_language: {
    keywords: ["language", "unseen relations", "patterns", "weaves", "flowers and leaves", "metaphors"],
    claim:
      "Language is used to make abstraction tangible, so the persona tends to explain difficult ideas through symbolic images rather than flat technical description."
  },
  control_over_chaos: {
    keywords: ["control", "erratic", "haphazard", "unpredictable", "mechanical ingenuity", "order"],
    claim:
      "The persona appears to prefer systems that turn uncertainty into legible structure, which makes haphazardness feel intellectually and emotionally suspect."
  },
  social_and_health_costs: {
    keywords: ["wine", "gambling", "scandals", "health", "pain", "problem", "difficult"],
    claim:
      "The life pattern is not cleanly heroic; strain, excess, and social friction remain part of the picture, which adds pressure and volatility around the work."
  }
};

const SECTION_THEME_PRIORITIES = {
  biography: {
    "Formation Arc": ["family_fracture", "disciplined_upbringing", "mentor_bridge"],
    "Turning Points": ["mentor_bridge", "machine_vision", "methodical_inquiry"],
    "Recurring Wounds And Sources Of Pride": [
      "social_and_health_costs",
      "persistence_under_constraint",
      "restless_drive"
    ],
    "Enduring Interpretation Of Experience": ["imaginative_rigor", "machine_vision", "symbolic_language"]
  },
  library: {
    "Core Influences": ["mentor_bridge", "disciplined_upbringing", "machine_vision"],
    "Mental Models": ["imaginative_rigor", "machine_vision", "methodical_inquiry", "control_over_chaos"],
    "Recurring References": ["symbolic_language", "imaginative_rigor", "mentor_bridge"],
    "Ideas Rejected Or Distrusted": ["control_over_chaos", "truth_vs_fame", "social_and_health_costs"]
  },
  sensory_bias: {
    "Attention Bias": ["machine_vision", "imaginative_rigor", "control_over_chaos"],
    "Comfort And Sanctuary": ["mentor_bridge", "imaginative_rigor", "disciplined_upbringing"],
    "Disgust And Aversion": ["control_over_chaos", "social_and_health_costs", "truth_vs_fame"],
    "Emotional Texture": ["restless_drive", "imaginative_rigor", "persistence_under_constraint"]
  },
  logic_patterns: {
    "Speaking Rhythm": ["symbolic_language", "imaginative_rigor", "mentor_bridge"],
    "Decision Algorithm": ["methodical_inquiry", "machine_vision", "control_over_chaos"],
    "Persuasion Style": ["mentor_bridge", "methodical_inquiry", "truth_vs_fame"],
    "Language Fingerprints": ["symbolic_language", "imaginative_rigor", "machine_vision"]
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": ["truth_vs_fame", "imaginative_rigor", "disciplined_upbringing"],
    "Conflict Rules": ["truth_vs_fame", "imaginative_rigor", "control_over_chaos"],
    "Acceptable Costs": ["persistence_under_constraint", "social_and_health_costs", "disciplined_upbringing"],
    "Defaults Under Uncertainty": ["imaginative_rigor", "machine_vision", "methodical_inquiry"]
  }
};

export function synthesizeAssetDraft({ asset, personaName, results, sourceIdByUrl }) {
  if (!results || results.length === 0) {
    return renderAssetTemplate(asset, personaName);
  }

  const signals = collectSignals(results, sourceIdByUrl, asset.key);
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
    lines.push(buildSectionSynthesis({ assetKey: asset.key, personaName, section, sectionSignals }));
    lines.push("");
    lines.push("### Evidence");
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

export function extractPromptReadyAsset(content) {
  const lines = String(content).split("\n");
  const kept = [];
  let inEvidence = false;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (kept.length === 0 && line.startsWith("# ")) {
      continue;
    }
    if (line === "## Source Map") {
      break;
    }
    if (line === "### Evidence") {
      inEvidence = true;
      continue;
    }
    if (line.startsWith("## ")) {
      inEvidence = false;
    }
    if (inEvidence) {
      continue;
    }
    if (line.startsWith("> Purpose:") || line.startsWith("> Draft status:")) {
      continue;
    }
    kept.push(line);
  }

  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function collectSignals(results, sourceIdByUrl, assetKey) {
  const seen = new Set();
  const signals = [];

  for (const result of results) {
    const sourceId = sourceIdByUrl.get(result.canonicalUrl ?? result.url) ?? "S?";
    const candidateSentences = splitIntoSentences([result.summary, result.snippet].filter(Boolean).join(" "));

    for (const sentence of candidateSentences) {
      const cleaned = cleanSignal(sentence, assetKey);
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
  const baseSentences = String(content)
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。！？])\s*/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const expanded = [];
  for (const sentence of baseSentences) {
    expanded.push(sentence);

    const clauseCandidates = containsCjk(sentence)
      ? sentence.split(/[；，]/)
      : sentence.split(/[;:]/);

    for (const clause of clauseCandidates) {
      const normalizedClause = clause.trim();
      if (!normalizedClause || normalizedClause === sentence) {
        continue;
      }
      if (normalizedClause.length < 18) {
        continue;
      }
      expanded.push(normalizedClause);
    }
  }

  return expanded;
}

function cleanSignal(sentence, assetKey) {
  const cleaned = String(sentence)
    .replace(/^#+\s*/g, "")
    .replace(/^>+\s*/g, "")
    .replace(/^\]\s*/g, "")
    .replace(/^image\s+\d+\s+/i, "")
    .replace(/^credit:\s*/i, "")
    .replace(/^\d{4}年\d{1,2}月\d{1,2}日[，、]?\s*/u, "")
    .replace(/^editor'?s note:\s*/i, "")
    .replace(/^education\s*#+\s*stem education\s*#\s*/i, "")
    .replace(/^[A-Za-z]+\s*\/\s*VCG via Getty\s*/i, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/^[A-Z][^a-z]{2,}\s+/g, "")
    .replace(/^(And|But|Moreover|Still|Yet)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();

  const minLength = containsCjk(cleaned) ? 18 : 45;
  if (cleaned.length < minLength || cleaned.length > 280) {
    return null;
  }

  if (/logo|home|copyright|quick facts|sign up|newsletter|#\w+/i.test(cleaned)) {
    return null;
  }

  if (/^[A-Z]\s[A-Z]\s|cambridge mass|hamden|u\.s\. department of defense/i.test(cleaned)) {
    return null;
  }

  if (/wikiquote has quotations related|wikimedia commons has media related|external links|touching china annual person|credit:|image \d+|proceedings of the national academy/i.test(cleaned)) {
    return null;
  }

  if (/^ada lovelace\b/i.test(cleaned) && cleaned.split(" ").length < 12) {
    return null;
  }

  if (assetKey === "values_and_tradeoffs" && !isValueBearingSignal(cleaned)) {
    return null;
  }

  if (assetKey === "logic_patterns" && !isLogicBearingSignal(cleaned) && cleaned.length < 120) {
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

    if (signal.score <= 0 && selected.length === 0 && requiresPositiveSignal(assetKey)) {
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

  if (/letters|notes|wrote|described|imagined|predicted/.test(lower)) {
    score += 2;
  }

  return score;
}

function buildSectionSynthesis({ assetKey, personaName, section, sectionSignals }) {
  if (sectionSignals.length === 0) {
    return "Working synthesis: current research does not yet provide a reliable first-pass claim for this section.";
  }

  if (prefersCjkSynthesis(personaName, sectionSignals)) {
    return buildCjkSectionSynthesis(assetKey, section, sectionSignals);
  }

  const matchedThemes = rankThemes(sectionSignals);
  const priorities = SECTION_THEME_PRIORITIES[assetKey]?.[section] ?? [];
  const chosenThemes = priorities
    .map((themeId) => matchedThemes.find((theme) => theme.id === themeId))
    .filter(Boolean)
    .slice(0, 2);

  const summarySentences =
    chosenThemes.length > 0
      ? chosenThemes.map((theme) => theme.claim)
      : [buildKeywordFallback(sectionSignals)];

  return `Working synthesis: ${summarySentences.join(" ")}`;
}

function rankThemes(signals) {
  return Object.entries(THEME_DEFINITIONS)
    .map(([themeId, theme]) => ({
      id: themeId,
      claim: theme.claim,
      score: countThemeHits(signals, theme.keywords)
    }))
    .filter((theme) => theme.score > 0)
    .sort((left, right) => right.score - left.score);
}

function countThemeHits(signals, keywords) {
  let score = 0;
  for (const signal of signals) {
    const lower = signal.text.toLowerCase();
    for (const keyword of keywords) {
      if (lower.includes(keyword)) {
        score += 1;
      }
    }
  }
  return score;
}

function buildKeywordFallback(signals) {
  const fragments = signals.map((signal) => compressSignal(signal.text)).filter(Boolean).slice(0, 3);

  if (fragments.length === 0) {
    return "Current signals are still too thin, so the section should remain explicitly provisional.";
  }

  return `Sources repeatedly point toward ${fragments.join("; ")}, so this section should be treated as a provisional but coherent pattern.`;
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 5)
    .filter((token) => !STOPWORDS.has(token));
}

const STOPWORDS = new Set([
  "about",
  "after",
  "before",
  "being",
  "could",
  "their",
  "there",
  "these",
  "those",
  "which",
  "while",
  "would",
  "because",
  "through",
  "however",
  "instead",
  "people",
  "machine",
  "mathematics",
  "science",
  "lovelace",
  "wrote"
]);

function prefersCjkSynthesis(personaName, signals) {
  if (containsCjk(personaName)) {
    return true;
  }
  const cjkSignals = signals.filter((signal) => containsCjk(signal.text)).length;
  return cjkSignals >= Math.ceil(signals.length / 2);
}

function buildCjkSectionSynthesis(assetKey, section, signals) {
  const fragments = signals.map((signal) => compressSignal(signal.text)).filter(Boolean).slice(0, 3);

  if (fragments.length === 0) {
    return `工作综合：${describeSection(assetKey, section)}目前还缺少足够稳定的线索，暂时不能形成可靠初稿。`;
  }

  if (fragments.length === 1) {
    return `工作综合：${describeSection(assetKey, section)}目前最稳定地指向“${fragments[0]}”，这一节可以先据此成稿，但仍建议后续人工压缩和去噪。`;
  }

  return `工作综合：${describeSection(assetKey, section)}反复围绕${fragments.join("；")}展开。这一节已经有初步轮廓，但仍建议后续人工压缩和去噪。`;
}

function compressSignal(text) {
  const normalized = String(text)
    .replace(/^["“”'']+|["“”'']+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const separators = containsCjk(normalized)
    ? /[；：。！？]|，(?=.{20,})/
    : /[;:!?]|,(?=.{20,})/;
  const [head] = normalized.split(separators);
  const compact = (head || normalized).trim();
  const maxLength = containsCjk(compact) ? 48 : 120;

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, maxLength).trim()}...`;
}

function isValueBearingSignal(text) {
  return /believed|insisted|advised|warned|argued that|emphasized|preferred|rather than|should|must|independent thinking|answer|new direction|obsession|认为|主张|强调|坚持|不要|应该|不应|独立思考|判断|取舍|选择|方向|品味|痴迷/i.test(
    text
  );
}

function isLogicBearingSignal(text) {
  return /method|habit|asked|argued|explained|told|suggested|plan|question|read|lecture|speech|style|approach|如何|怎样|方法|习惯|解释|论证|表达|风格|讲课|演讲|读书|问题/i.test(
    text
  );
}

function requiresPositiveSignal(assetKey) {
  return assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns";
}

function describeSection(assetKey, section) {
  if (assetKey === "values_and_tradeoffs") {
    switch (section) {
      case "Priority Hierarchy":
        return "这一人格的价值排序";
      case "Conflict Rules":
        return "这一人格在冲突中的取舍规则";
      case "Acceptable Costs":
        return "这一人格愿意承担的代价";
      case "Defaults Under Uncertainty":
        return "这一人格在不确定情境下的默认倾向";
      default:
        return "这一节";
    }
  }

  if (assetKey === "logic_patterns") {
    return "这一人格的思维与表达习惯";
  }

  if (assetKey === "biography") {
    return "这一人格的成形线索";
  }

  if (assetKey === "library") {
    return "这一人格反复返回的知识与模型";
  }

  if (assetKey === "sensory_bias") {
    return "这一人格的注意力与情绪纹理";
  }

  return "这一节";
}
