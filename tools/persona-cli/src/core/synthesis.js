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
    "Speaking Rhythm": [
      "wrote",
      "described",
      "letters",
      "notes",
      "poetical",
      "patterns",
      "访谈",
      "对话",
      "讲话",
      "演讲",
      "回答",
      "口吻",
      "语气",
      "风格"
    ],
    "Decision Algorithm": [
      "plan",
      "calculate",
      "method",
      "logic",
      "reason",
      "machine",
      "program",
      "方法",
      "判断",
      "问题",
      "方向",
      "必要",
      "研究方法",
      "taste"
    ],
    "Persuasion Style": [
      "argued",
      "explained",
      "translated",
      "annotate",
      "notes",
      "described",
      "解释",
      "强调",
      "主张",
      "反驳",
      "回答",
      "说服"
    ],
    "Language Fingerprints": [
      "poetical",
      "patterns",
      "science",
      "engine",
      "quote",
      "metaphor",
      "美",
      "对称",
      "风格",
      "品味",
      "circle",
      "traditional"
    ]
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": [
      "truth",
      "science",
      "mathematics",
      "imagination",
      "discipline",
      "ambition",
      "传统",
      "国家利益",
      "团体利益",
      "中庸",
      "品味",
      "教育",
      "独立思考"
    ],
    "Conflict Rules": [
      "but",
      "despite",
      "however",
      "between",
      "while",
      "although",
      "truth",
      "fame",
      "保守",
      "激进",
      "必要",
      "方向",
      "极端",
      "平衡"
    ],
    "Acceptable Costs": [
      "continued",
      "despite",
      "mother",
      "children",
      "work",
      "discipline",
      "debt",
      "花精力",
      "坚持",
      "长期",
      "代价",
      "投入"
    ],
    "Defaults Under Uncertainty": [
      "imagined",
      "predicted",
      "believed",
      "suggested",
      "could",
      "might",
      "通常",
      "倾向",
      "判断",
      "哪类问题",
      "研究方法",
      "愿意"
    ]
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

export function synthesizeAssetDraft({ asset, personaName, aliases = [], results, sourceIdByUrl }) {
  if (!results || results.length === 0) {
    return renderAssetTemplate(asset, personaName);
  }

  const personaMarkers = buildPersonaMarkers(personaName, aliases);
  const signals = collectSignals(results, sourceIdByUrl, asset.key, personaName, aliases);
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
  const usedSignals = [];

  for (const section of asset.sections) {
    const sectionSignals = selectSectionSignals({
      assetKey: asset.key,
      section,
      signals,
      personaMarkers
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

    usedSignals.push(...sectionSignals);
    for (const signal of sectionSignals) {
      lines.push(`- ${signal.text} [${signal.sourceId}]`);
    }
    lines.push("");
  }

  lines.push("## Source Map");
  lines.push("");

  const usedSourceIds = new Set();
  for (const signal of usedSignals) {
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
    if (line === "## Source Map" || line === "## Synthesis Notes") {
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
    if (
      line.startsWith("> Purpose:") ||
      line.startsWith("> Draft status:") ||
      line.startsWith("> Synthesis provider:")
    ) {
      continue;
    }
    kept.push(line);
  }

  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function collectSignals(results, sourceIdByUrl, assetKey, personaName, aliases) {
  const seen = new Set();
  const signals = [];
  const personaMarkers = buildPersonaMarkers(personaName, aliases);

  for (const result of results) {
    const sourceId = sourceIdByUrl.get(result.canonicalUrl ?? result.url) ?? "S?";
    const candidateTexts = collectCandidateTexts(result, assetKey, personaMarkers);

    for (const candidate of candidateTexts) {
      const candidateSentences = splitIntoSentences(candidate.text);

      for (const sentence of candidateSentences) {
        const cleaned = cleanSignal(sentence, assetKey, personaMarkers);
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
          url: result.url,
          summary: result.summary ?? "",
          sourceKind: candidate.sourceKind,
          sourceBoost: candidate.sourceBoost
        });
      }
    }
  }

  return signals;
}

function collectCandidateTexts(result, assetKey, personaMarkers) {
  const candidates = [];
  const summaryText = [result.summary, result.snippet].filter(Boolean).join(" ");
  if (summaryText) {
    candidates.push({
      text: summaryText,
      sourceKind: "summary",
      sourceBoost: 0
    });
  }

  const rawContent = normalizeRawContent(result.rawContent);
  if (!rawContent) {
    return candidates;
  }

  const blocks = rawContent
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .filter((block) => block.length >= 24 && block.length <= 1600);

  for (const block of blocks) {
    if (!looksRelevantRawBlock(block, assetKey, personaMarkers)) {
      continue;
    }

    candidates.push({
      text: block,
      sourceKind: "raw",
      sourceBoost: DIRECT_QUOTE_PATTERN.test(block) ? 4 : 2
    });
  }

  return candidates;
}

function normalizeRawContent(content) {
  return String(content ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\t/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function looksRelevantRawBlock(block, assetKey, personaMarkers) {
  if (isUiNoise(block)) {
    return false;
  }

  const assetHint = RAW_CONTENT_HINTS[assetKey];
  if (assetHint?.test(block)) {
    if (requiresPersonaSpecificSignal(assetKey) && !referencesPersona(block, personaMarkers)) {
      return DIRECT_QUOTE_PATTERN.test(block) && !hasNonPersonaSpeakerLabel(block, personaMarkers);
    }
    return true;
  }

  if (!DIRECT_QUOTE_PATTERN.test(block)) {
    return false;
  }

  return !hasNonPersonaSpeakerLabel(block, personaMarkers);
}

function isUiNoise(block) {
  return /首页|新用户注册|选择字号|进入专题|related content|date|editor'?s note|education ###|stem education/i.test(
    block
  );
}

function splitIntoSentences(content) {
  const normalized = String(content).replace(/\r/g, "");
  const baseSentences = normalized
    .split(/(?:\n+|(?<=[.!?。！？]))\s*/)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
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

function cleanSignal(sentence, assetKey, personaMarkers) {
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
    .replace(/^\s*[-*]\s*/g, "")
    .replace(/^[（(][一二三四五六七八九十0-9]+[）)]\s*/u, "")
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

  if (/首页|新用户注册|选择字号|进入专题|本文共阅读|更新时间|教育学|思想库|关键词|笔会/i.test(cleaned)) {
    return null;
  }

  if (/\/wiki\/|traditional chinese characters|pinyin|^\|.*\|$/i.test(cleaned)) {
    return null;
  }

  if (
    /为了更好理解.+育人理念|影响.+品味的几个因素|本文作者|本文转载|课程的经历与心得|我愿结合自己的学习与研究经历|研究品味和风格及其对培育杰出人才的启示/i.test(
      cleaned
    )
  ) {
    return null;
  }

  if (
    assetKey === "values_and_tradeoffs" &&
    /近日|在接受《中国科学报》专访时|在谈及这段往事时指出|作为.+联合培养的博士研究生|拥有良好科学品味的科研人员|不好的科学品味可能导致研究方向的迷失/i.test(
      cleaned
    )
  ) {
    return null;
  }

  if (requiresPersonaSpecificSignal(assetKey) && hasNonPersonaSpeakerLabel(cleaned, personaMarkers)) {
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

function selectSectionSignals({ assetKey, section, signals, personaMarkers }) {
  const keywords = SECTION_KEYWORDS[assetKey]?.[section] ?? [];
  const ranked = signals
    .map((signal) => ({
      ...signal,
      score: scoreSignal(signal, keywords, section, assetKey, personaMarkers)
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

function scoreSignal(signal, keywords, section, assetKey, personaMarkers) {
  const text = signal.text;
  const lower = text.toLowerCase();
  let score = signal.sourceBoost ?? 0;
  const sourceHasPersona = sourceLooksPersonaSpecific(signal, personaMarkers);
  const textHasPersona = referencesPersona(text, personaMarkers);

  for (const keyword of keywords) {
    if (lower.includes(String(keyword).toLowerCase())) {
      score += 3;
    }
  }

  if (DIRECT_QUOTE_PATTERN.test(text)) {
    score += 2;
  }

  if (signal.sourceKind === "raw") {
    score += 1;
  }

  if (requiresPersonaSpecificSignal(assetKey)) {
    if (sourceHasPersona) {
      score += 4;
    } else {
      score -= 6;
    }

    if (textHasPersona) {
      score += 3;
    } else if (!isFirstPersonPrincipleStatement(text) && !isFirstPersonMethodStatement(text)) {
      score -= 4;
    }

    if (hasNonPersonaSpeakerLabel(text, personaMarkers)) {
      score -= 10;
    }
  }

  if (section === "Language Fingerprints" && /".+?"|'.+?'|“.+?”/g.test(text)) {
    score += 3;
  }

  if (assetKey === "logic_patterns" && /方法|风格|处理问题|解释|分析|回答|taste|style|approach|method/i.test(text)) {
    score += 4;
  }

  if (assetKey === "values_and_tradeoffs" && /传统|激进|保守|国家利益|团体利益|中庸|品味|花精力|判断|independent thinking|national interest|tradition|radical|conservative/i.test(text)) {
    score += 4;
  }

  if (isFirstPersonPrincipleStatement(text) && assetKey === "values_and_tradeoffs") {
    score += 7;
  }

  if (isFirstPersonMethodStatement(text) && assetKey === "logic_patterns") {
    score += 7;
  }

  const sectionBonus = SECTION_BONUS_PATTERNS[assetKey]?.[section];
  if (sectionBonus?.test(text)) {
    score += 5;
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

const RAW_CONTENT_HINTS = {
  logic_patterns:
    /访谈|对话|演讲|讲话|风格|品味|taste|style|approach|method|处理问题|解释|分析|回答|讲|说|对称|美|本质|脚踏实地/i,
  values_and_tradeoffs:
    /访谈|对话|品味|风格|taste|tradition|conservative|radical|independent thinking|国家利益|团体利益|中庸|必要|方向|应该|不应|坚持|花精力|判断/i
};

const DIRECT_QUOTE_PATTERN = /“[^”]{6,}”|"[^"]{6,}"|杨振宁[:：]|杨先生[:：]|Professor Yang[:：]/i;

const SECTION_BONUS_PATTERNS = {
  logic_patterns: {
    "Speaking Rhythm": /言简意赅|一针见血|口吻|语气|讲话|回答|演讲|风格|party is over|主见/i,
    "Decision Algorithm": /直觉|修正自己的直觉|讨论|研究方法|新方向|不要进入|僧多粥少|问题扩大|判断|taste/i,
    "Persuasion Style": /反驳|强调|主张|舌战群儒|不受别人左右|解释|说服/i,
    "Language Fingerprints": /对称支配力量|D\+E\+F|保守的革命者|品味|风格|对称|数学之美|物理之美/i
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": /品味|传统|国家利益|团体利益|教育|独立思考|数学之美|物理之美/i,
    "Conflict Rules": /只在必要的情况下|必要|新方向|保守|激进|极端|中庸|平衡/i,
    "Acceptable Costs": /花精力|坚持|投入|长期|代价|努力|专注/i,
    "Defaults Under Uncertainty": /判断哪些|哪类问题|研究方法|通常|倾向|最好不要|修正自己的直觉/i
  }
};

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
  return /\b(believed|insisted|advised|warned|argued that|emphasized|preferred|rather than|should|must|independent thinking|answer|new direction|obsession|tradition|conservative|radical|national interest|balance|middle way)\b|认为|主张|强调|坚持|不要|应该|不应|独立思考|判断|取舍|选择|方向|品味|痴迷|传统|保守|激进|国家利益|团体利益|中庸/i.test(
    text
  );
}

function isLogicBearingSignal(text) {
  return /method|habit|asked|argued|explained|told|suggested|plan|question|read|lecture|speech|style|approach|taste|symmetry|beauty|如何|怎样|方法|习惯|解释|论证|表达|风格|讲课|演讲|读书|问题|品味|对称|美|直接|平淡|脚踏实地|本质/i.test(
    text
  );
}

function isFirstPersonPrincipleStatement(text) {
  return /杨振宁[:：].*(我|我们)|杨先生[:：].*(我|我们)|\bI\b.*(think|believe|prefer|value)|我重视|我想|我觉得|我同意|我还要说/i.test(
    text
  );
}

function isFirstPersonMethodStatement(text) {
  return /杨振宁[:：].*(方法|问题|方向|直觉|对称)|杨先生[:：].*(方法|问题|方向|直觉|对称)|\bI\b.*(approach|think|want|believe)|我在.*(研究|想)|我想到|我认为|我想|我觉得/i.test(
    text
  );
}

function requiresPositiveSignal(assetKey) {
  return assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns";
}

function requiresPersonaSpecificSignal(assetKey) {
  return assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns";
}

function buildPersonaMarkers(personaName, aliases = []) {
  return [personaName, ...aliases]
    .map((value) => String(value ?? "").trim().toLowerCase())
    .filter(Boolean);
}

function referencesPersona(text, personaMarkers) {
  const lower = String(text ?? "").toLowerCase();
  return personaMarkers.some((marker) => lower.includes(marker));
}

function sourceLooksPersonaSpecific(signal, personaMarkers) {
  return referencesPersona(signal.title, personaMarkers) || referencesPersona(signal.url, personaMarkers);
}

function hasNonPersonaSpeakerLabel(text, personaMarkers) {
  const match = String(text ?? "").match(/^([^：:]{2,24})[：:]/);
  if (!match) {
    return false;
  }

  const speaker = match[1].trim().toLowerCase();
  if (!speaker) {
    return false;
  }

  return !personaMarkers.some((marker) => speaker.includes(marker) || marker.includes(speaker));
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
