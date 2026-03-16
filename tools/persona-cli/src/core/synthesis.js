import { renderAssetTemplate } from "./assets.js";
import { containsCjk, trimExcerpt } from "./utils.js";

const PROVISIONAL_SENTENCE =
  "Current research does not yet provide a reliable first-pass claim for this section.";

const HIGH_RISK_ASSETS = new Set(["logic_patterns", "values_and_tradeoffs"]);
const CONTROLLED_INFERENCE_ASSETS = new Set(["biography", "library"]);

const ASSET_SIGNAL_RULES = {
  biography:
    /born|childhood|family|mother|father|early|war|mentor|moved|returned|formed|upbringing|\u751f\u5e73|\u6210\u957f|\u65e9\u5e74|\u5bb6\u5ead|\u6bcd\u4eb2|\u7236\u4eb2|\u6218\u4e89|\u5bfc\u5e08|\u8f6c\u6298|\u6c42\u5b66/iu,
  library:
    /mentor|teacher|letters|writings|essay|lecture|interview|papers|book|books|read|reading|theory|model|framework|symmetry|influence|\u5bfc\u5e08|\u8001\u5e08|\u4e66\u4fe1|\u8457\u4f5c|\u6f14\u8bb2|\u8bbf\u8c08|\u6587\u96c6|\u95ee\u7b54|\u7406\u8bba|\u6a21\u578b|\u6846\u67b6|\u601d\u60f3|\u5f71\u54cd/iu,
  sensory_bias:
    /habit|noticed|detail|comfort|calm|disgust|preference|restless|texture|habitual|\u4e60\u60ef|\u7ec6\u8282|\u504f\u597d|\u538c\u6076|\u5b89\u9759|\u70e6\u8e81|\u6ce8\u610f/iu,
  logic_patterns:
    /interview|speech|lecture|conversation|style|method|judgment|taste|argued|explained|asked|wrote|\u8bbf\u8c08|\u6f14\u8bb2|\u8bb2\u5ea7|\u5bf9\u8bdd|\u98ce\u683c|\u65b9\u6cd5|\u5224\u65ad|\u54c1\u5473|\u8bba\u8bc1|\u89e3\u91ca/iu,
  values_and_tradeoffs:
    /believed|insisted|emphasized|preferred|rather than|should|must|principle|discipline|truth|integrity|independent thinking|taste|direction|\u8ba4\u4e3a|\u5f3a\u8c03|\u575a\u6301|\u5b81\u53ef|\u800c\u4e0d\u662f|\u5e94\u8be5|\u4e0d\u5e94|\u539f\u5219|\u7eaa\u5f8b|\u771f\u7406|\u54c1\u5473|\u65b9\u5411|\u72ec\u7acb\u601d\u8003/iu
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
  /book cover|author page|books by/i,
  /bibsource|crossref|booktitle|acknowledgement/i,
  /related reading|related articles|source[:：]|\u76f8\u5173\u9605\u8bfb|\u76f8\u5173\u6587\u7ae0|\u6765\u6e90[:\uff1a]/iu
];

const NOISE_PATTERNS = [
  /copyright|newsletter|sign up|follow us|related content|external links|wikimedia commons|viewtype=html/i,
  /explore prizes|look for popular awards|board of trustees/i,
  /let'?s move on/i,
  /bibtex|bibliography|netlib|springer verlag|selected papers,\s*springer/i,
  /selected papers.*book cover|amazon|thriftbooks|goodreads|author central/i
];

const SECTION_PROFILES = {
  biography: {
    "Formation Arc": {
      cues: ["father", "mother", "childhood", "raised", "campus", "tutor", "education", "family"],
      required:
        /father|mother|childhood|raised|tutor|education|family|campus|\u7236\u4eb2|\u6bcd\u4eb2|\u6210\u957f|\u5bb6\u5ead|\u6559\u80b2|\u6821\u56ed/iu,
      avoid: /wife|husband|children|award|honorary doctorate|board of trustees/i,
      lead: "The formation arc centers on"
    },
    "Turning Points": {
      cues: ["mentor", "introduced", "met", "moved", "returned", "studied", "translated", "published"],
      required:
        /mentor|introduced|met|moved|returned|studied|translated|published|joined|left|\u5bfc\u5e08|\u8ba4\u8bc6|\u6c42\u5b66|\u56de\u56fd|\u8f6c\u6298|\u53d1\u8868/iu,
      avoid: /award|committee|board of trustees|children/i,
      lead: "The clearest turning points cluster around"
    },
    "Recurring Wounds And Sources Of Pride": {
      cues: ["traumatic", "illness", "pressure", "loss", "pride", "legacy", "strain"],
      required:
        /traumatic|illness|pressure|loss|pride|legacy|strain|suffered|paralysed|punished|\u538b\u529b|\u75be\u75c5|\u75db\u82e6|\u9ebb\u75f9|\u81ea\u8c6a|\u58f0\u671b/iu,
      lead: "The emotional pattern repeatedly returns to"
    },
    "Enduring Interpretation Of Experience": {
      cues: ["believed", "described", "aspiration", "science", "mathematics", "imagination", "interpreted"],
      required:
        /believed|described|aspiration|science|mathematics|imagination|interpreted|wrote|thought|\u8ba4\u4e3a|\u7406\u89e3|\u89e3\u91ca|\u79d1\u5b66|\u6570\u5b66|\u60f3\u8c61\u529b/iu,
      lead: "Across these experiences, the durable interpretation appears to be that"
    }
  },
  library: {
    "Core Influences": {
      cues: ["mentor", "teacher", "letters", "babbage", "somerville", "father", "institution"],
      required:
        /mentor|teacher|letters|babbage|somerville|de morgan|influence|university|father|\u5bfc\u5e08|\u8001\u5e08|\u4e66\u4fe1|\u5f71\u54cd|\u5b66\u6821|\u7236\u4eb2/iu,
      avoid: /book cover|author page|buy now|price|out of stock/i,
      lead: "The most durable influences appear to be"
    },
    "Mental Models": {
      cues: ["model", "theory", "method", "symmetry", "gauge", "operations", "science", "mathematics"],
      required:
        /model|theory|method|symmetry|gauge|operations|science|mathematics|poetical science|framework|\u6a21\u578b|\u7406\u8bba|\u65b9\u6cd5|\u5bf9\u79f0|\u89c4\u8303|\u79d1\u5b66|\u6570\u5b66/iu,
      avoid: /book cover|author page|price|out of stock/i,
      lead: "The recurring mental models point toward"
    },
    "Recurring References": {
      cues: ["letters", "notes", "wrote", "returned", "analytical engine", "papers", "science"],
      required:
        /letters|notes|wrote|returned|analytical engine|papers|science|mathematics|writings|\u4e66\u4fe1|\u624b\u7a3f|\u8bba\u6587|\u79d1\u5b66|\u6570\u5b66/iu,
      avoid: /book cover|author page|price|out of stock/i,
      lead: "The persona repeatedly returns to"
    },
    "Ideas Rejected Or Distrusted": {
      cues: ["rather than", "instead", "not", "without", "distrust", "against"],
      required:
        /rather than|instead|not|without|distrust|against|avoid|\u800c\u4e0d\u662f|\u800c\u975e|\u53cd\u5bf9|\u8b66\u60d5|\u62d2\u7edd/iu,
      avoid: /book cover|author page|price|out of stock/i,
      lead: "The clearest negative boundary is against"
    }
  },
  sensory_bias: {
    "Attention Bias": { cues: ["noticed", "attention", "detail", "pattern"], lead: "What this persona seems to notice first is" },
    "Comfort And Sanctuary": { cues: ["comfort", "calm", "music", "study"], lead: "The material suggests the persona settles most around" },
    "Disgust And Aversion": { cues: ["disgust", "chaos", "reject"], lead: "The clearest aversion is toward" },
    "Emotional Texture": { cues: ["restless", "wonder", "discipline"], lead: "The emotional texture feels closest to" }
  },
  logic_patterns: {
    "Speaking Rhythm": { cues: ["speech", "lecture", "interview", "style"], lead: "Direct source language repeatedly stresses" },
    "Decision Algorithm": { cues: ["method", "judgment", "evidence", "taste"], lead: "Direct source language repeatedly stresses" },
    "Persuasion Style": { cues: ["argued", "explained", "persuaded", "conversation"], lead: "Direct source language repeatedly stresses" },
    "Language Fingerprints": { cues: ["language", "metaphor", "quote", "style"], lead: "Direct source language repeatedly stresses" }
  },
  values_and_tradeoffs: {
    "Priority Hierarchy": { cues: ["truth", "discipline", "integrity", "independent", "taste"], lead: "Direct source language repeatedly stresses" },
    "Conflict Rules": { cues: ["rather than", "instead", "choose", "conflict"], lead: "Direct source language repeatedly stresses" },
    "Acceptable Costs": { cues: ["despite", "continued", "cost", "sacrifice"], lead: "Direct source language repeatedly stresses" },
    "Defaults Under Uncertainty": { cues: ["uncertainty", "might", "judgment", "taste"], lead: "Direct source language repeatedly stresses" }
  }
};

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
    .filter((block) => block.length >= 40 && block.length <= 1400)
    .slice(0, 10);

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
    .split(/(?:\n+|(?<=[.!?。！？])\s+)/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const expanded = [];
  for (const sentence of sentences) {
    expanded.push(sentence);
    const clauses = containsCjk(sentence) ? sentence.split(/[，；。]/u) : sentence.split(/[;:]/u);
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
  const cleaned = sanitizeSignal(sentence);
  const minLength = containsCjk(cleaned) ? 14 : 28;

  if (!cleaned || cleaned.length < minLength || cleaned.length > 280) {
    return null;
  }

  if (WEAK_SIGNAL_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return null;
  }

  if (NOISE_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return null;
  }

  if ((cleaned.match(/\d/g) || []).length > 18) {
    return null;
  }

  if (/[{}=]{2,}/.test(cleaned)) {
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

  return trimExcerpt(cleaned, containsCjk(cleaned) ? 170 : 220);
}

function sanitizeSignal(sentence) {
  return repairSignalText(String(sentence ?? ""))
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
}

function repairSignalText(content) {
  return String(content ?? "")
    .normalize("NFKC")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/鈥檚/g, "'s")
    .replace(/鈥檛/g, "n't")
    .replace(/鈥檒l/g, "'ll")
    .replace(/鈥檝e/g, "'ve")
    .replace(/鈥檙e/g, "'re")
    .replace(/鈥檓/g, "'m")
    .replace(/鈥淚/g, '"I')
    .replace(/鈥淭/g, '"T')
    .replace(/鈥淎/g, '"A')
    .replace(/鈥渢/g, '"t')
    .replace(/鈥渨/g, '"w')
    .replace(/鈥渕/g, '"m')
    .replace(/鈥/g, '"')
    .replace(/鈥攁|鈥攖|鈥攅|鈥攊|鈥攐|鈥攎|鈥攑|鈥攆/g, "-")
    .replace(/…/g, "...")
    .trim();
}

function looksLikeFirstPersonReflection(content) {
  return /\bI\b|\bmy\b|\bme\b|\u6211/u.test(content);
}

function selectSectionSignals({ assetKey, section, signals }) {
  const profile = SECTION_PROFILES[assetKey]?.[section];
  const ranked = signals
    .map((signal) => ({
      ...signal,
      score: scoreSignal({ signal, profile, assetKey, section })
    }))
    .filter((signal) => signal.score > 0)
    .sort((left, right) => right.score - left.score || left.text.length - right.text.length);

  const selected = [];
  const usedSourceIds = new Set();
  const usedFragments = new Set();
  const maxSignals = CONTROLLED_INFERENCE_ASSETS.has(assetKey) ? 4 : 3;

  for (const signal of ranked) {
    if (selected.length >= maxSignals) {
      break;
    }

    const fragmentKey = distillFragment(signal.text).toLowerCase();
    if (!fragmentKey || usedFragments.has(fragmentKey)) {
      continue;
    }

    if (usedSourceIds.has(signal.sourceId) && selected.length >= 2) {
      continue;
    }

    selected.push(signal);
    usedSourceIds.add(signal.sourceId);
    usedFragments.add(fragmentKey);
  }

  return selected;
}

function scoreSignal({ signal, profile, assetKey, section }) {
  let score = 0;

  if (signal.sourceTier === "high") {
    score += 4;
  } else if (signal.sourceTier === "medium") {
    score += 2;
  } else {
    score -= 4;
  }

  if (signal.sourceKind === "raw") {
    score += 2;
  }

  if (signal.personaMentioned || looksLikeFirstPersonReflection(signal.text)) {
    score += 2;
  }

  if (profile) {
    for (const cue of profile.cues ?? []) {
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

  if (CONTROLLED_INFERENCE_ASSETS.has(assetKey)) {
    score += scoreControlledInferenceSignal({ assetKey, section, signal });
  }

  if (WEAK_SIGNAL_PATTERNS.some((pattern) => pattern.test(signal.text))) {
    score -= 6;
  }

  if (NOISE_PATTERNS.some((pattern) => pattern.test(signal.text) || pattern.test(signal.title))) {
    score -= 8;
  }

  if (HIGH_RISK_ASSETS.has(assetKey) && signal.sourceTier === "low") {
    score -= 4;
  }

  return score;
}

function scoreControlledInferenceSignal({ assetKey, section, signal }) {
  let score = 0;
  const text = signal.text;
  const title = signal.title ?? "";

  if (assetKey === "biography") {
    if (section === "Formation Arc") {
      if (/father.*left|never saw.*father|mother.*raised|brought up|raised in|campus|tutor|education/i.test(text)) {
        score += 4;
      }
    }

    if (section === "Turning Points") {
      if (/introduced|mentor|met|studied|returned|translated|published|decided to get more serious/i.test(text)) {
        score += 4;
      }
    }

    if (section === "Recurring Wounds And Sources Of Pride") {
      if (/traumatic|suffered|illness|punished|pressure|pride|legacy/i.test(text)) {
        score += 4;
      }
    }

    if (section === "Enduring Interpretation Of Experience") {
      if (/poetical science|aspirations|science|mathematics|imagination|independent/i.test(text)) {
        score += 4;
      }
    }
  }

  if (assetKey === "library") {
    if (/thriftbooks|amazon|author page|books by|book cover/i.test(`${title} ${text}`)) {
      score -= 10;
    }

    if (section === "Core Influences") {
      if (/mary somerville|charles babbage|de morgan|father|tsinghua|chicago|mentor|teacher/i.test(text)) {
        score += 5;
      }
    }

    if (section === "Mental Models") {
      if (/poetical science|analytical engine|science of operations|symmetry|gauge|statistical mechanics|particle physics|method/i.test(text)) {
        score += 5;
      }
    }

    if (section === "Recurring References") {
      if (/letters|notes|writings|science|mathematics|analytical engine|papers/i.test(text)) {
        score += 4;
      }
    }

    if (section === "Ideas Rejected Or Distrusted") {
      if (/rather than|instead|not|without|avoid|distrust|against/i.test(text)) {
        score += 4;
      }
    }
  }

  return score;
}

function buildSectionSynthesis({ assetKey, section, sectionSignals }) {
  if (sectionSignals.length === 0) {
    return PROVISIONAL_SENTENCE;
  }

  const sourceIds = new Set(sectionSignals.map((signal) => signal.sourceId));
  const supportedSignals = sectionSignals.filter((signal) => signal.sourceTier !== "low");
  const hasEnoughSupport =
    supportedSignals.length >= 2 &&
    (sourceIds.size >= 2 || supportedSignals.some((signal) => signal.sourceTier === "high"));

  if (HIGH_RISK_ASSETS.has(assetKey) && !hasEnoughSupport) {
    return PROVISIONAL_SENTENCE;
  }

  if (CONTROLLED_INFERENCE_ASSETS.has(assetKey)) {
    if (!hasEnoughSupport) {
      return PROVISIONAL_SENTENCE;
    }

    const controlled = buildControlledInferenceSynthesis({ assetKey, section, sectionSignals });
    if (controlled) {
      return controlled;
    }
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
  return trimExcerpt(`${lead} ${joinPhrases(fragments)}.`, 420);
}

function buildControlledInferenceSynthesis({ assetKey, section, sectionSignals }) {
  if (assetKey === "biography") {
    return buildBiographySynthesis(section, sectionSignals);
  }

  if (assetKey === "library") {
    return buildLibrarySynthesis(section, sectionSignals);
  }

  return null;
}

function buildBiographySynthesis(section, sectionSignals) {
  const phrases = uniquePhrases(
    sectionSignals.map((signal) => summarizeBiographySignal(section, signal.text))
  );

  if (phrases.length === 0) {
    return null;
  }

  if (section === "Formation Arc") {
    return trimExcerpt(
      `The formation arc centers on ${joinPhrases(phrases.slice(0, 2))}.`,
      240
    );
  }

  if (section === "Turning Points") {
    return trimExcerpt(
      `The clearest turning points cluster around ${joinPhrases(phrases.slice(0, 2))}.`,
      240
    );
  }

  if (section === "Recurring Wounds And Sources Of Pride") {
    return trimExcerpt(
      `The emotional pattern repeatedly returns to ${joinPhrases(phrases.slice(0, 2))}.`,
      240
    );
  }

  if (section === "Enduring Interpretation Of Experience") {
    return trimExcerpt(
      `Across these experiences, the durable interpretation appears to be that ${joinPhrases(phrases.slice(0, 2))}.`,
      280
    );
  }

  return null;
}

function buildLibrarySynthesis(section, sectionSignals) {
  const phrases = uniquePhrases(
    sectionSignals.map((signal) => summarizeLibrarySignal(section, signal.text))
  );

  if (phrases.length === 0) {
    return null;
  }

  if (section === "Core Influences") {
    return trimExcerpt(
      `The most durable influences appear to be ${joinPhrases(phrases.slice(0, 3))}.`,
      260
    );
  }

  if (section === "Mental Models") {
    return trimExcerpt(
      `The recurring mental models point toward ${joinPhrases(phrases.slice(0, 2))}.`,
      260
    );
  }

  if (section === "Recurring References") {
    return trimExcerpt(
      `The persona repeatedly returns to ${joinPhrases(phrases.slice(0, 2))}.`,
      260
    );
  }

  if (section === "Ideas Rejected Or Distrusted") {
    return trimExcerpt(
      `The clearest negative boundary is against ${joinPhrases(phrases.slice(0, 2))}.`,
      260
    );
  }

  return null;
}

function summarizeBiographySignal(section, text) {
  if (section === "Formation Arc") {
    if (/father.*left|never saw.*father|father then left/i.test(text)) {
      return "her father's early absence";
    }
    if (/mother feared|save her daughter from developing|independent modern woman/i.test(text)) {
      return "a maternal push to discipline imagination through mathematics and science";
    }
    if (/mother.*raised|mother.*education|tutor|mathematics and science|disciplined approach/i.test(text)) {
      return "a disciplined education in mathematics and science shaped by her mother";
    }
    if (/academically inclined atmosphere|campus of tsinghua|father was a professor of mathematics/i.test(text)) {
      return "an academically inclined childhood around her father's mathematics work";
    }
    if (/pursued his education at prestigious institutions|university of chicago|earned his phd/i.test(text)) {
      return "early training in institutions that anchored later scientific work";
    }
    if (/partially paralysed|measles|spent a significant amount of time studying/i.test(text)) {
      return "illness that pushed her toward concentrated study";
    }
  }

  if (section === "Turning Points") {
    if (/died in greece|never returned to england|never saw him again|father.*left|only a few weeks after/i.test(text)) {
      return "";
    }
    if (/mary somerville.*introduced.*charles babbage|introduced.*charles babbage/i.test(text)) {
      return "meeting Mary Somerville and then Charles Babbage";
    }
    if (/wanted to find a .* mathematical instructor|get more serious about mathematics/i.test(text)) {
      return "deciding to pursue mathematics with greater seriousness";
    }
    if (/received.*ph\.?d|university of chicago|national southwest associated university/i.test(text)) {
      return "advanced training at the institutions that anchored later work";
    }
    if (/translated.*analytical engine|published.*notes/i.test(text)) {
      return "turning collaboration into published technical work";
    }
  }

  if (section === "Recurring Wounds And Sources Of Pride") {
    if (/traumatic childhood|never saw him again|father.*died/i.test(text)) {
      return "the wound of paternal absence and a difficult childhood";
    }
    if (/punished|forced to lie absolutely still|repeat tasks until/i.test(text)) {
      return "pressure toward discipline and perfection";
    }
    if (/nobel prize|first computer programmer|enchantress of numbers|major contributions/i.test(text)) {
      return "pride attached to lasting intellectual achievement";
    }
  }

  if (section === "Enduring Interpretation Of Experience") {
    if (/poetical science|science is religion|imagination/i.test(text)) {
      return "imagination and formal science belong in the same act of discovery";
    }
    if (/aspirations|mathematics|independent modern woman/i.test(text)) {
      return "serious study can become a path to intellectual independence";
    }
    if (/science and patriotism|promote work in the sciences/i.test(text)) {
      return "science should be treated as a civilizational obligation, not just a private career";
    }
  }

  return distillFragment(text);
}

function summarizeLibrarySignal(section, text) {
  if (section === "Core Influences") {
    if (/lack of mentors|greatest obstacle/i.test(text)) {
      return "";
    }
    if (/babbage served as a mentor|\bbabbage\b/i.test(text)) {
      return "Charles Babbage's mentorship";
    }
    if (/mary somerville/i.test(text)) {
      return "Mary Somerville's mentorship";
    }
    if (/charles babbage|analytical engine/i.test(text)) {
      return "Charles Babbage and the Analytical Engine";
    }
    if (/gifted and perceptive teacher|letters unfold/i.test(text)) {
      return "a demanding tutorial relationship sustained through letters";
    }
    if (/de morgan/i.test(text)) {
      return "advanced mathematical study with Augustus De Morgan";
    }
    if (/father was a professor of mathematics|campus of tsinghua/i.test(text)) {
      return "a home environment shaped by mathematics and Tsinghua";
    }
    if (/university of chicago|national southwest associated university/i.test(text)) {
      return "training in the institutions that formed later theoretical work";
    }
  }

  if (section === "Mental Models") {
    if (/let'?s move on|broader intellectual background/i.test(text)) {
      return "";
    }
    if (/poetical science/i.test(text)) {
      return "poetical science as a bridge between imagination and formal method";
    }
    if (/science of operations|analytical engine/i.test(text)) {
      return "symbolic operations as something richer than calculation alone";
    }
    if (/symmetry/i.test(text)) {
      return "symmetry as a deep organizing principle";
    }
    if (/gauge theory|yang-mills/i.test(text)) {
      return "gauge structure as a unifying framework";
    }
    if (/statistical mechanics|particle physics|condensed matter/i.test(text)) {
      return "formal theory tied back to physical behavior across scales";
    }
  }

  if (section === "Recurring References") {
    if (/letters|back-and-forth letters|open letter/i.test(text)) {
      return "letters as a working space for technical and personal thought";
    }
    if (/analytical engine|notes/i.test(text)) {
      return "the Analytical Engine and the notes around it";
    }
    if (/science|mathematics|research style|scientific taste/i.test(text)) {
      return "science as a disciplined but imaginative practice";
    }
  }

  if (section === "Ideas Rejected Or Distrusted") {
    if (/not unlike|we might note/i.test(text)) {
      return "";
    }
    if (/rather than|instead of|not .* calculation alone/i.test(text)) {
      return distillNegativeBoundary(text);
    }
  }

  return distillFragment(text);
}

function distillNegativeBoundary(text) {
  const cleaned = distillFragment(text).replace(/\.$/, "");
  if (!cleaned) {
    return "";
  }

  return cleaned.startsWith("against ") ? cleaned.slice("against ".length) : cleaned;
}

function distillFragment(content) {
  const text = repairSignalText(String(content ?? ""))
    .replace(/^(and|but|however|still|yet|therefore)\s+/i, "")
    .replace(/^(the material suggests|sources repeatedly frame|the clearest turning points cluster around)\s+/i, "")
    .replace(/^(across these experiences,? the durable interpretation appears to be that)\s+/i, "")
    .trim();

  if (!text) {
    return "";
  }

  const clauses = containsCjk(text) ? text.split(/[，；。]/u) : text.split(/[,:;]/u);
  const picked = clauses
    .map((clause) => clause.trim())
    .find((clause) => clause.length >= (containsCjk(text) ? 10 : 18));

  const fragment = trimExcerpt(picked || text, containsCjk(text) ? 90 : 120)
    .replace(/\s+\.\.\.$/, "")
    .replace(/\.+$/, "")
    .trim();

  return WEAK_SIGNAL_PATTERNS.some((pattern) => pattern.test(fragment)) ? "" : fragment;
}

function joinPhrases(phrases) {
  const normalized = uniquePhrases(phrases).slice(0, 3);
  if (normalized.length === 0) {
    return "";
  }
  if (normalized.length === 1) {
    return normalized[0];
  }
  if (normalized.length === 2) {
    return `${normalized[0]} and ${normalized[1]}`;
  }
  return `${normalized.slice(0, -1).join(", ")}, and ${normalized[normalized.length - 1]}`;
}

function uniquePhrases(values) {
  const seen = new Set();
  const phrases = [];

  for (const value of values) {
    const normalized = String(value ?? "").trim().replace(/\.+$/, "");
    if (!normalized) {
      continue;
    }
    const key = normalized.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    phrases.push(normalized);
  }

  return phrases;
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
