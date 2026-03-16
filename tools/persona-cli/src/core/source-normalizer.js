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
  /author central/i,
  /external links/i,
  /wikimedia commons/i,
  /viewtype=html/i,
  /\u9996\u9875|\u76f8\u5173\u9605\u8bfb|\u76f8\u5173\u6587\u7ae0|\u8d23\u4efb\u7f16\u8f91|\u6765\u6e90[:\uff1a]/u
];

const HIGH_TRUST_PATTERNS = [
  /nobelprize\.org/i,
  /ias\.edu/i,
  /\.edu(\.|\/|$)/i,
  /\.gov(\.|\/|$)/i,
  /britannica\.com/i,
  /nature\.com/i,
  /science\.org/i,
  /(tsinghua|pku|nankai|zju)\.edu\.cn/i,
  /pubmed\.ncbi\.nlm\.nih\.gov/i
];

const LOW_TRUST_PATTERNS = [
  /wikipedia\.org/i,
  /wikiquote\.org/i,
  /substack\.com/i,
  /wordpress/i,
  /medium\.com/i,
  /youtube\.com/i,
  /netlib\.org\/bibnet/i,
  /thriftbooks\.com/i,
  /goodreads\.com/i,
  /bookshop\.org/i,
  /amazon\./i,
  /instagram\.com/i,
  /facebook\.com/i,
  /x\.com/i,
  /twitter\.com/i,
  /azquotes\.com/i,
  /weread\.qq\.com\/web\/search/i
];

const HIGH_RISK_SOURCE_CUES =
  /interview|speech|lecture|conversation|memoir|letters|oral history|\u8bbf\u8c08|\u6f14\u8bb2|\u8bb2\u5ea7|\u5bf9\u8bdd|\u56de\u5fc6|\u4e66\u4fe1|\u53e3\u8ff0/u;

const BIOGRAPHICAL_CUES =
  /biography|memoir|profile|obituary|history|\u751f\u5e73|\u4f20\u8bb0|\u4eba\u7269|\u56de\u5fc6|\u53e3\u8ff0/u;

const BEHAVIORAL_CUES =
  /belief|principle|judgment|taste|style|approach|method|discipline|independent thinking|\u4ef7\u503c|\u539f\u5219|\u5224\u65ad|\u54c1\u5473|\u98ce\u683c|\u65b9\u6cd5|\u7eaa\u5f8b|\u72ec\u7acb\u601d\u8003/u;

const COMMON_CHINESE_CHARACTERS =
  /[\u7684\u4e00\u662f\u4e0d\u4e86\u5728\u4eba\u6709\u6211\u4ed6\u8fd9\u4e2a\u4eec\u4e2d\u6765\u4e0a\u5927\u4e3a\u548c\u56fd\u5730\u5230\u4ee5\u8bf4\u65f6\u8981\u5c31\u51fa\u4f1a\u53ef\u4e5f\u4f60\u5bf9\u751f\u80fd\u800c\u5b50\u90a3\u5f97\u4e8e\u7740\u4e0b\u81ea\u4e4b\u5e74\u8fc7\u53d1\u540e\u4f5c\u91cc\u7528\u9053\u884c\u6240\u7136\u5bb6\u79cd\u4e8b\u6210\u65b9\u591a\u7ecf\u4e48\u53bb\u6cd5\u5b66\u5982\u90fd\u540c\u73b0\u5f53\u6ca1\u52a8\u9762\u8d77\u770b\u5b9a\u5929\u5206\u8fd8\u8fdb\u597d\u5c0f\u90e8\u5176\u4e9b\u4e3b\u6837\u7406\u5fc3\u5979\u672c\u524d\u5f00\u4f46\u56e0\u53ea\u4ece\u60f3\u5b9e\u65e5\u519b\u8005\u610f\u65e0\u529b\u5b83\u4e0e\u957f\u628a\u673a\u5341\u6c11\u7b2c\u516c\u6b64\u5df2\u5de5\u4f7f\u60c5\u660e\u6027\u77e5\u5168\u4e09\u53c8\u5173\u70b9\u6b63\u4e1a\u5916\u5c06\u4e24\u9ad8\u95f4\u7531\u95ee\u5f88\u6700\u91cd\u5e76\u7269\u624b\u5e94\u6218\u5411\u5934\u6587\u4f53\u653f\u7f8e\u76f8\u89c1\u88ab\u5229\u4ec0\u4e8c\u7b49\u4ea7\u6216\u65b0\u5df1\u5236\u8eab\u679c\u52a0\u897f\u65af\u6708\u8bdd\u5408\u56de\u7279\u4ee3\u5185\u4fe1\u8868\u5316\u8001\u7ed9\u4e16\u4f4d\u6b21\u5ea6\u95e8\u4efb\u5e38\u5148\u6d77\u901a\u6559\u513f\u539f\u4e1c\u58f0\u63d0\u53ca\u6bd4\u5458\u89e3\u6c34\u540d\u771f\u8bba\u5904\u8d70\u4e49\u5404\u5165\u51e0\u53e3\u8ba4\u6761\u5e73\u7cfb\u6c14\u9898\u6d3b\u66f4\u522b\u6253\u5973\u53d8\u56db\u795e\u603b\u4f55\u7535\u6570\u5b89\u5c11\u62a5\u624d\u7ed3\u53cd\u53d7\u76ee\u592a\u91cf\u518d\u611f\u5efa\u52a1\u505a\u63a5\u5fc5\u573a\u4ef6\u8ba1\u7ba1\u671f\u5e02\u76f4\u5fb7\u8d44\u547d\u5c71\u91d1\u6307\u514b\u8bb8\u7edf\u533a\u4fdd\u81f3\u961f\u5f62\u793e\u4fbf\u7a7a\u51b3\u6cbb\u5c55\u9a6c\u79d1\u53f8\u4e94\u57fa\u773c\u4e66\u975e\u5219\u542c\u767d\u5374\u754c\u8fbe\u5149\u653e\u5f3a\u5373\u50cf\u96be\u4e14\u6743\u601d\u738b\u8c61\u5b8c\u8bbe\u5f0f\u8272\u8def\u8bb0\u5357\u54c1\u4f4f\u544a]/u;

const SUSPICIOUS_MOJIBAKE_PATTERNS = [
  /\uFFFD/u,
  /鈥|鍦|鏉|浠|鍝|閲|璁|鐨|闄|绉|瀛/u,
  /â€™|â€œ|â€|â€˜|â€“|â€”|â€¦/u,
  /芒鈧|閳|锟/u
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

  if (title === "Untitled" && !summary && !rawContent) {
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

  if (looksLikeCorruptedText(sourceText) || looksLikeCorruptedText(searchText)) {
    return "low";
  }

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
  if (!text) {
    return false;
  }

  if (SUSPICIOUS_MOJIBAKE_PATTERNS.some((pattern) => pattern.test(text))) {
    return true;
  }

  const cjkChars = text.match(/\p{Script=Han}/gu) ?? [];
  if (cjkChars.length < 10) {
    return false;
  }

  const commonChars = text.match(COMMON_CHINESE_CHARACTERS) ?? [];
  return commonChars.length / cjkChars.length < 0.18;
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
