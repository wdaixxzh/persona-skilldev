import { renderAssetTemplate } from "./assets.js";
import { containsCjk, trimExcerpt } from "./utils.js";

const PROVISIONAL_SENTENCE =
  "Current research does not yet provide a reliable first-pass claim for this section.";

const HIGH_RISK_ASSETS = new Set(["logic_patterns", "values_and_tradeoffs"]);

const ASSET_SIGNAL_RULES = {
  biography:
    /born|childhood|family|mother|father|early|war|mentor|moved|returned|formed|生平|成长|早年|家庭|母亲|父亲|战乱|导师|转折|回国/u,
  library:
    /mentor|teacher|book|books|read|reading|theory|model|framework|symmetry|influence|导师|老师|著作|阅读|理论|模型|框架|对称|影响/u,
  sensory_bias:
    /habit|noticed|detail|comfort|calm|disgust|preference|restless|texture|habitual|习惯|细节|偏好|厌恶|慰藉|安静|焦灼|注意/u,
  logic_patterns:
    /interview|speech|lecture|conversation|style|method|judgment|taste|argued|explained|asked|wrote|访谈|演讲|讲座|对话|风格|方法|判断|品味|论证|解释|提问/u,
  values_and_tradeoffs:
    /believed|insisted|emphasized|preferred|rather than|should|must|principle|discipline|truth|integrity|independent thinking|taste|direction|认为|强调|坚持|宁可|而不是|应该|不应|原则|纪律|真理|品味|方向|独立思考/u
};

const SECTION_PROFILES = {
  biography: {
    "Formation Arc": {
      cues: ["born", "childhood", "family", "mother", "father", "early", "成长", "早年", "家庭", "母亲", "父亲"],
      required: /born|childhood|grew up|raised|mother|father|family|early|young|birth|生于|早年|成长|家庭|母亲|父亲/u,
      avoid: /father of three children|married|wife|husband|honorary doctorate|award/i,
      lead: "Sources repeatedly frame the persona's formation around"
    },
    "Turning Points": {
      cues: ["mentor", "moved", "war", "returned", "studied", "published", "导师", "求学", "回国", "转折"],
      required: /mentor|war|returned|studied|moved|published|joined|left|求学|战乱|回国|转向|导师|发表/u,
      avoid: /honorary doctorate|award|recognized by|nobel prize committee/i,
      lead: "The clearest turning points cluster around"
    },
    "Recurring Wounds And Sources Of Pride": {
      cues: ["pressure", "illness", "loss", "legacy", "recognition", "strain", "压力", "疾病", "失去", "荣誉", "坚持"],
      required: /pressure|illness|loss|legacy|recognition|strain|maligned|pride|压力|疾病|失去|荣誉|坚持|受挫/u,
      lead: "The emotional pattern repeatedly returns to"
    },
    "Enduring Interpretation Of Experience": {
      cues: ["believed", "described", "thought", "interpreted", "认为", "理解", "解释", "看待"],
      required: /believed|described|thought|interpreted|saw|wrote|认为|理解|解释|看待|写道/u,
      lead: "Across these experiences, the durable interpretation appears to be that"
    }
  },
  library: {
    "Core Influences": {
      cues: ["mentor", "teacher", "letters", "book", "books", "导师", "老师", "著作", "书", "书信"],
      required: /mentor|teacher|book|books|letters|influence|导师|老师|著作|阅读|书信|影响/u,
      lead: "The strongest recurring influences come from"
    },
    "Mental Models": {
      cues: ["model", "theory", "method", "symmetry", "logic", "framework", "模型", "理论", "方法", "对称", "框架"],
      required: /model|theory|method|symmetry|logic|framework|poetical science|模型|理论|方法|对称|框架|诗性科学/u,
      lead: "The research material points to durable mental models around"
    },
    "Recurring References": {
      cues: ["described", "returned", "wrote", "called", "quote", "写道", "提到", "回到", "反复"],
      required: /described|returned|wrote|called|quote|letters|writings|写道|提到|回到|反复|书信/u,
      lead: "The persona repeatedly returns to"
    },
    "Ideas Rejected Or Distrusted": {
      cues: ["rather than", "against", "distrust", "rejected", "instead", "反对", "警惕", "拒绝", "而不是"],
      required: /rather than|against|distrust|rejected|instead|not|without|反对|警惕|拒绝|而不是|不愿/u,
      lead: "The clearest negative boundary is against"
    }
  },
  sensory_bias: {
    "Attention Bias": {
      cues: ["noticed", "attention", "patterns", "detail", "first", "注意", "细节", "模式", "首先"],
      lead: "What this persona seems to notice first is"
    },
    "Comfort And Sanctuary": {
      cues: ["comfort", "calm", "music", "study", "friend", "安静", "慰藉", "放松", "阅读"],
      lead: "The material suggests the persona settles most around"
    },
    "Disgust And Aversion": {
      cues: ["disgust", "haphazard", "chaos", "reject", "厌恶", "混乱", "草率", "轻浮"],
      lead: "The clearest aversion is toward"
    },
    "Emotional Texture": {
      cues: ["restless", "ambition", "wonder", "discipline", "restraint", "焦灼", "雄心", "克制", "专注"],
      lead: "The emotional texture feels closest to"
    }
  },
  logic_patterns: {
    "Speaking Rhythm": {
      cues: ["speech", "lecture", "interview", "style", "speaking", "演讲", "访谈", "表达", "节奏", "风格"],
      lead: "Direct source language repeatedly stresses"
    },
    "Decision Algorithm": {
      cues: ["method", "judgment", "plan", "evidence", "logic", "taste", "方法", "判断", "证据", "逻辑", "品味"],
      lead: "Direct source language repeatedly stresses"
    },
    "Persuasion Style": {
      cues: ["argued", "explained", "persuaded", "conversation", "论证", "解释", "说服", "对话"],
      lead: "Direct source language repeatedly stresses"
    },
    "Language Fingerprints": {
      cues: ["language", "metaphor", "style", "quote", "语言", "比喻", "措辞", "风格"],
      lead: "Direct source language repeatedly stresses"
    }
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": {
      cues: ["truth", "discipline", "integrity", "independent", "taste", "direction", "真理", "纪律", "独立思考", "品味", "方向"],
      lead: "Direct source language repeatedly stresses"
    },
    "Conflict Rules": {
      cues: ["rather than", "instead", "under conflict", "choose", "宁可", "而不是", "选择", "冲突"],
      lead: "Direct source language repeatedly stresses"
    },
    "Acceptable Costs": {
      cues: ["despite", "continued", "cost", "sacrifice", "pressure", "代价", "牺牲", "承受", "仍然"],
      lead: "Direct source language repeatedly stresses"
    },
    "Defaults Under Uncertainty": {
      cues: ["uncertainty", "suggested", "might", "judgment", "taste", "不确定", "倾向", "判断", "品味"],
      lead: "Direct source language repeatedly stresses"
    }
  }
};

const WEAK_SIGNAL_PATTERNS = [
  /^many of .* letters are stored/i,
  /^letters shed light on/i,
  /celebrated role model/i,
  /first time on bbc/i,
  /published .* article/i,
  /who was [a-z]/i,
  /ai-generated image/i,
  /print article|email article/i,
  /相关阅读|相关文章|来源[:：]|责任编辑/u
];

export function synthesizeAssetDraft({ asset, personaName, aliases = [], results, sourceIdByUrl }) {
  if (!results || results.length === 0) {
    return renderAssetTemplate(asset, personaName);
  }

  const personaMarkers = buildPersonaMarkers(personaName, aliases);
  const signals = collectSignals({ results, assetKey: asset.key, sourceIdByUrl, personaMarkers });

  if (signals.length === 0) {
    return renderAssetTemplate(asset, personaName, results);
  }

  const lines = [
    `# ${asset.title}: ${personaName}`,
    "",
    `> Purpose: ${asset.purpose}`,
    "> Draft status: Auto-synthesized from normalized research results. Review and refine before treating this persona asset as canonical.",
    ""
  ];
  const usedSignals = [];

  for (const section of asset.sections) {
    const sectionSignals = selectSectionSignals({ assetKey: asset.key, section, signals });
    const synthesis = buildSectionSynthesis({ assetKey: asset.key, section, sectionSignals });

    lines.push(`## ${section}`);
    lines.push(synthesis);
    lines.push("");
    lines.push("### Evidence");
    lines.push("");

    if (sectionSignals.length === 0) {
      lines.push("- No clear source-backed signal surfaced yet.");
      lines.push("");
      continue;
    }

    for (const signal of sectionSignals.slice(0, 3)) {
      usedSignals.push(signal);
      lines.push(`- ${signal.text} [${signal.sourceId}]`);
    }
    lines.push("");
  }

  const uniqueSignals = dedupeBySourceId(usedSignals);
  if (uniqueSignals.length > 0) {
    lines.push("## Source Map");
    lines.push("");
    for (const signal of uniqueSignals) {
      lines.push(`- ${signal.sourceId}: ${signal.title}`);
      lines.push(`  - URL: ${signal.url}`);
      lines.push("");
    }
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

function collectSignals({ results, assetKey, sourceIdByUrl, personaMarkers }) {
  const seen = new Set();
  const signals = [];

  for (const result of results) {
    const sourceId = sourceIdByUrl.get(result.canonicalUrl ?? result.url) ?? "S?";
    const candidates = collectCandidateTexts({ result, assetKey, personaMarkers });

    for (const candidate of candidates) {
      for (const sentence of splitIntoSentences(candidate.text)) {
        const cleaned = cleanSignal({ sentence, assetKey, personaMarkers });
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
          sourceTier: result.sourceTier ?? "medium",
          sourceKind: candidate.sourceKind,
          languageHint: result.languageHint ?? (containsCjk(cleaned) ? "cjk" : "latin"),
          personaMentioned:
            result.personaMentioned ?? referencesPersona(`${result.title} ${cleaned}`, personaMarkers)
        });
      }
    }
  }

  return signals;
}

function collectCandidateTexts({ result, assetKey, personaMarkers }) {
  const candidates = [];
  const summaryText = [result.summary, result.snippet].filter(Boolean).join(" ");
  const summaryMentionsPersona = referencesPersona(summaryText, personaMarkers);

  if (
    summaryText &&
    (!HIGH_RISK_ASSETS.has(assetKey) ||
      result.sourceTier === "high" ||
      summaryMentionsPersona ||
      looksLikeFirstPersonReflection(summaryText))
  ) {
    candidates.push({ text: summaryText, sourceKind: "summary" });
  }

  const rawBlocks = String(result.rawContent ?? "")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .filter((block) => block.length >= 40 && block.length <= 1200)
    .slice(0, 8);

  for (const block of rawBlocks) {
    if (
      HIGH_RISK_ASSETS.has(assetKey) &&
      !referencesPersona(block, personaMarkers) &&
      !looksLikeFirstPersonReflection(block) &&
      !ASSET_SIGNAL_RULES[assetKey].test(block)
    ) {
      continue;
    }

    candidates.push({ text: block, sourceKind: "raw" });
  }

  return candidates;
}

function splitIntoSentences(content) {
  const normalized = String(content ?? "")
    .replace(/\r/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const sentences = normalized
    .split(/(?:\n+|(?<=[.!?。！？])\s+)/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const expanded = [];
  for (const sentence of sentences) {
    expanded.push(sentence);
    const clauses = containsCjk(sentence) ? sentence.split(/[，；]/) : sentence.split(/[;:]/);
    for (const clause of clauses) {
      const normalizedClause = clause.trim();
      if (!normalizedClause || normalizedClause === sentence || normalizedClause.length < 18) {
        continue;
      }
      expanded.push(normalizedClause);
    }
  }

  return expanded;
}

function cleanSignal({ sentence, assetKey, personaMarkers }) {
  const cleaned = String(sentence ?? "")
    .replace(/^#+\s*/g, "")
    .replace(/^>+\s*/g, "")
    .replace(/^\s*[-*]\s*/g, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/^editor'?s note:\s*/i, "")
    .replace(/^credit:\s*/i, "")
    .replace(/^\d{4}[-/]\d{1,2}[-/]\d{1,2}\s*/g, "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const minLength = containsCjk(cleaned) ? 16 : 32;
  if (cleaned.length < minLength || cleaned.length > 280) {
    return null;
  }

  if (WEAK_SIGNAL_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return null;
  }

  if (/copyright|newsletter|sign up|follow us|related content|external links|wikimedia commons|viewtype=html/i.test(cleaned)) {
    return null;
  }

  if ((cleaned.match(/\d/g) || []).length > 18) {
    return null;
  }

  if (!ASSET_SIGNAL_RULES[assetKey]?.test(cleaned)) {
    return null;
  }

  if (
    HIGH_RISK_ASSETS.has(assetKey) &&
    !referencesPersona(cleaned, personaMarkers) &&
    !looksLikeFirstPersonReflection(cleaned)
  ) {
    return null;
  }

  return trimExcerpt(cleaned, containsCjk(cleaned) ? 160 : 220);
}

function looksLikeFirstPersonReflection(content) {
  return /\bI\b|\bmy\b|\bme\b|我/u.test(content);
}

function selectSectionSignals({ assetKey, section, signals }) {
  const profile = SECTION_PROFILES[assetKey]?.[section];
  const ranked = signals
    .map((signal) => ({
      ...signal,
      score: scoreSignal({ signal, profile, assetKey })
    }))
    .filter((signal) => signal.score > 0)
    .sort((left, right) => right.score - left.score || left.text.length - right.text.length);

  const selected = [];
  const usedSourceIds = new Set();
  const usedFragments = new Set();

  for (const signal of ranked) {
    if (selected.length >= 3) {
      break;
    }

    const fragmentKey = distillFragment(signal.text).toLowerCase();
    if (!fragmentKey || usedFragments.has(fragmentKey)) {
      continue;
    }

    if (usedSourceIds.has(signal.sourceId) && (HIGH_RISK_ASSETS.has(assetKey) || selected.length >= 2)) {
      continue;
    }

    selected.push(signal);
    usedSourceIds.add(signal.sourceId);
    usedFragments.add(fragmentKey);
  }

  return selected;
}

function scoreSignal({ signal, profile, assetKey }) {
  let score = 0;

  if (signal.sourceTier === "high") {
    score += 4;
  } else if (signal.sourceTier === "medium") {
    score += 2;
  } else {
    score -= 3;
  }

  if (signal.sourceKind === "raw") {
    score += 2;
  }

  if (signal.personaMentioned || looksLikeFirstPersonReflection(signal.text)) {
    score += 2;
  }

  if (profile) {
    for (const cue of profile.cues) {
      if (String(signal.text).toLowerCase().includes(String(cue).toLowerCase())) {
        score += 2;
      }
    }

    if (profile.required && !profile.required.test(signal.text)) {
      score -= 4;
    }

    if (profile.avoid && profile.avoid.test(signal.text)) {
      score -= 8;
    }
  }

  if (/\"|“|”|‘|’/.test(signal.text)) {
    score += 1;
  }

  if (containsCjk(signal.text) === (signal.languageHint === "cjk")) {
    score += 1;
  }

  if (WEAK_SIGNAL_PATTERNS.some((pattern) => pattern.test(signal.text))) {
    score -= 6;
  }

  if (HIGH_RISK_ASSETS.has(assetKey) && signal.sourceTier === "low") {
    score -= 4;
  }

  return score;
}

function buildSectionSynthesis({ assetKey, section, sectionSignals }) {
  if (sectionSignals.length === 0) {
    return PROVISIONAL_SENTENCE;
  }

  const sourceIds = new Set(sectionSignals.map((signal) => signal.sourceId));
  const hasEnoughSupport =
    sourceIds.size >= 2 &&
    sectionSignals.some((signal) => signal.sourceKind === "raw" || signal.sourceTier === "high");

  if (HIGH_RISK_ASSETS.has(assetKey) && !hasEnoughSupport) {
    return PROVISIONAL_SENTENCE;
  }

  const profile = SECTION_PROFILES[assetKey]?.[section];
  const fragments = sectionSignals
    .slice(0, 2)
    .map((signal) => distillFragment(signal.text))
    .filter(Boolean);

  if (fragments.length === 0 || (HIGH_RISK_ASSETS.has(assetKey) && fragments.length < 2)) {
    return PROVISIONAL_SENTENCE;
  }

  if (containsCjk(fragments.join(" "))) {
    return trimExcerpt(fragments.join("；"), 220);
  }

  const lead = profile?.lead ?? "The strongest recurring pattern points toward";
  return trimExcerpt(`${lead}: ${fragments.join("; ")}.`, 420);
}

function distillFragment(content) {
  const text = String(content ?? "")
    .replace(/^(and|but|however|still|yet|therefore)\s+/i, "")
    .replace(/^(但|不过|而且|因此)\s*/u, "")
    .trim();

  if (!text) {
    return "";
  }

  const clauses = containsCjk(text) ? text.split(/[，；。]/) : text.split(/[,:;]/);
  const picked = clauses
    .map((clause) => clause.trim())
    .find((clause) => clause.length >= (containsCjk(text) ? 10 : 24));

  const fragment = trimExcerpt(picked || text, containsCjk(text) ? 90 : 140);
  return WEAK_SIGNAL_PATTERNS.some((pattern) => pattern.test(fragment)) ? "" : fragment;
}

function buildPersonaMarkers(personaName, aliases = []) {
  return [...new Set([personaName, ...aliases].map((item) => String(item).trim().toLowerCase()).filter(Boolean))];
}

function referencesPersona(content, markers) {
  const haystack = String(content ?? "").toLowerCase();
  return markers.some((marker) => haystack.includes(marker));
}

function dedupeBySourceId(signals) {
  const seen = new Set();
  const deduped = [];

  for (const signal of signals) {
    if (seen.has(signal.sourceId)) {
      continue;
    }
    seen.add(signal.sourceId);
    deduped.push(signal);
  }

  return deduped;
}
