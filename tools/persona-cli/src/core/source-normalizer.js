import { canonicalizeUrl, containsCjk, trimExcerpt } from "./utils.js";

const NAVIGATION_PATTERNS = [
  /sign up for updates/i,
  /newsletter/i,
  /subscribe/i,
  /follow us/i,
  /facebook|instagram|linkedin|x\.com|twitter/i,
  /cookie policy|privacy policy|terms of use/i,
  /related content/i,
  /editor'?s note/i,
  /external links/i,
  /wikimedia commons/i,
  /viewtype=html/i,
  /首页|相关阅读|相关文章|责任编辑|来源[:：]/u
];

const HIGH_TRUST_PATTERNS = [
  /nobelprize\.org/i,
  /ias\.edu/i,
  /\.edu(\.|\/|$)/i,
  /\.gov(\.|\/|$)/i,
  /britannica\.com/i,
  /nature\.com/i,
  /science\.org/i,
  /(tsinghua|pku|nankai|zju)\.edu\.cn/i
];

const LOW_TRUST_PATTERNS = [
  /wikipedia\.org/i,
  /wikiquote\.org/i,
  /substack\.com/i,
  /wordpress/i,
  /medium\.com/i,
  /youtube\.com/i,
  /instagram\.com/i,
  /facebook\.com/i,
  /x\.com/i,
  /twitter\.com/i
];

const HIGH_RISK_SOURCE_CUES =
  /interview|speech|lecture|conversation|memoir|letters|oral history|访谈|演讲|讲座|对话|回忆|书信|口述/u;

const BIOGRAPHICAL_CUES =
  /biography|memoir|profile|obituary|history|生平|传记|人物|回忆|口述/u;

const BEHAVIORAL_CUES =
  /belief|principle|judgment|taste|style|approach|method|discipline|independent thinking|价值|原则|判断|品味|风格|方法|纪律|独立思考/u;

const SUSPICIOUS_MOJIBAKE_PATTERNS = [
  /�/,
  /锟/,
  /鈥[檚榬榤榣榲淭淚淎]/u,
  /â€™|â€œ|â€|â€˜|â€“|â€”|â€¦/u,
  /鎴愰暱|鏃╁勾|瀹跺涵|鍥炲繂|璁胯皥|婕旇|鐞嗚|鏂规硶|鍒ゆ柇|鐩稿叧|璐ｄ换缂栬緫|鏉ユ簮/u
];

export function normalizeResearchResults({ results = [], personaName, aliases = [], assetKey }) {
  const markers = buildPersonaMarkers(personaName, aliases);

  return results
    .map((result) => normalizeResearchResult({ result, assetKey, markers }))
    .filter(Boolean);
}

function normalizeResearchResult({ result, assetKey, markers }) {
  const canonicalUrl = canonicalizeUrl(result.url);
  const title = sanitizeSingleLine(result.title);
  const summary = sanitizeSingleLine(result.summary ?? result.snippet ?? "");
  const snippet = sanitizeSingleLine(result.snippet ?? result.summary ?? "");
  const rawContent = sanitizeMultiline(result.rawContent ?? "");
  const searchText = [title, summary, rawContent].filter(Boolean).join(" ");
  const languageHint = containsCjk(searchText) ? "cjk" : "latin";
  const sourceTier = classifySourceTier({ url: result.url, title, assetKey, searchText });
  const personaMentioned = referencesPersona(searchText, markers);

  if (!title && !summary && !rawContent) {
    return null;
  }

  if (
    (assetKey === "logic_patterns" || assetKey === "values_and_tradeoffs") &&
    sourceTier === "low" &&
    !personaMentioned &&
    !HIGH_RISK_SOURCE_CUES.test(searchText)
  ) {
    return null;
  }

  return {
    ...result,
    title: title || "Untitled",
    url: result.url,
    canonicalUrl,
    summary,
    snippet,
    rawContent: trimExcerpt(rawContent, 8000),
    searchText,
    languageHint,
    sourceTier,
    personaMentioned
  };
}

function sanitizeSingleLine(content) {
  const cleaned = repairCommonMojibake(String(content ?? ""))
    .normalize("NFKC")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || looksLikeCorruptedText(cleaned) || looksLikeNavigation(cleaned)) {
    return "";
  }

  return cleaned;
}

function sanitizeMultiline(content) {
  const normalized = repairCommonMojibake(String(content ?? ""))
    .normalize("NFKC")
    .replace(/\r\n/g, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\t/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) {
    return "";
  }

  const keptLines = [];
  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line || line.length < 18) {
      continue;
    }
    if (looksLikeNavigation(line) || looksLikeCorruptedText(line)) {
      continue;
    }
    if ((line.match(/[=&_?[\]{}]/g) || []).length >= 3) {
      continue;
    }
    keptLines.push(line);
  }

  return keptLines.join("\n");
}

function classifySourceTier({ url, title, assetKey, searchText }) {
  const sourceText = `${url ?? ""} ${title ?? ""}`;

  if (LOW_TRUST_PATTERNS.some((pattern) => pattern.test(sourceText))) {
    return "low";
  }

  if (HIGH_TRUST_PATTERNS.some((pattern) => pattern.test(sourceText))) {
    return "high";
  }

  if ((assetKey === "logic_patterns" || assetKey === "values_and_tradeoffs") && HIGH_RISK_SOURCE_CUES.test(searchText)) {
    return "high";
  }

  if ((assetKey === "logic_patterns" || assetKey === "values_and_tradeoffs") && !BEHAVIORAL_CUES.test(searchText)) {
    return "low";
  }

  if (BIOGRAPHICAL_CUES.test(searchText)) {
    return "medium";
  }

  return "medium";
}

function looksLikeNavigation(content) {
  return NAVIGATION_PATTERNS.some((pattern) => pattern.test(content));
}

function looksLikeCorruptedText(content) {
  const text = String(content ?? "");
  return SUSPICIOUS_MOJIBAKE_PATTERNS.some((pattern) => pattern.test(text));
}

function buildPersonaMarkers(personaName, aliases = []) {
  return [...new Set([personaName, ...aliases].map((item) => String(item).trim().toLowerCase()).filter(Boolean))];
}

function referencesPersona(content, markers) {
  const haystack = String(content ?? "").toLowerCase();
  return markers.some((marker) => haystack.includes(marker));
}

function repairCommonMojibake(content) {
  return String(content ?? "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/â€™/g, "'")
    .replace(/â€œ|â€/g, '"')
    .replace(/â€|â€�/g, '"')
    .replace(/â€˜/g, "'")
    .replace(/â€“/g, "-")
    .replace(/â€”/g, "--")
    .replace(/â€¦/g, "...")
    .replace(/鈥檚/g, "'s")
    .replace(/鈥檛/g, "n't")
    .replace(/鈥榬e/g, "'re")
    .replace(/鈥榤/g, "'m")
    .replace(/鈥榣l/g, "'ll")
    .replace(/鈥榲e/g, "'ve")
    .replace(/鈥淭/g, '"T')
    .replace(/鈥淚/g, '"I')
    .replace(/鈥淎/g, '"A')
    .replace(/鈥渕/g, '"m')
    .replace(/鈥�/g, '"')
    .replace(/鈥/g, '"');
}
