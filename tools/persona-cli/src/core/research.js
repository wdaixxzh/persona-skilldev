import { canonicalizeUrl } from "./utils.js";
import { normalizeResearchResults } from "./source-normalizer.js";

const NOISE_PATTERNS = [
  /sign up for updates/i,
  /newsletter/i,
  /youtube/i,
  /instagram|facebook|linkedin|x\.com|twitter/i,
  /tickets|shop|podcast|event/i,
  /\bblog\b/i,
  /\breport\b/i,
  /wikimedia commons/i,
  /external links/i,
  /百科专题|报名|课程|活动/u
];

const ASSET_BIASES = {
  biography: {
    positive: [
      /biography|memoir|letters|history|childhood|life|legacy/i,
      /interview|profile|obituary/i,
      /生平|成长|早年|经历|传记|回忆|口述/u
    ],
    negative: [/quotes|kids|youtube/i]
  },
  library: {
    positive: [
      /mentor|writings|notes|philosophy|science|framework|model|lecture|essay|interview|selected papers|research style/i,
      /letters|conversation|memoir|papers/i,
      /思想|方法|导师|著作|理论|学术|回忆|访谈|演讲|文集|论文/u
    ],
    negative: [/kids|youtube|amazon|thriftbooks|goodreads|author page|book cover|bibtex|bibliography|netlib/i]
  },
  sensory_bias: {
    positive: [/habits|personality|preferences|details|memory/i, /性格|习惯|偏好|厌恶|细节|记忆/u],
    negative: [/newsletter|report|shop|event/i]
  },
  logic_patterns: {
    positive: [
      /interview|speech|lecture|style|speaking|letters|notes|argument/i,
      /访谈|演讲|表达|论证|风格|谈话|讲座/u
    ],
    negative: [/kids|youtube|event/i]
  },
  values_and_tradeoffs: {
    positive: [
      /beliefs|discipline|advised|insisted|emphasized|independent thinking|judgment|taste|research style/i,
      /interview|speech|lecture|memoir|letters/i,
      /价值|原则|取舍|品味|判断|方向|独立思考|研究风格|学术态度|坚持|强调/u
    ],
    negative: [/quotes|youtube|event|honors|awards|prize|biographical/i]
  }
};

const ASSET_MARKERS = {
  biography:
    /born|childhood|family|mother|father|early|moved|war|mentor|formation|raised|生平|成长|早年|家庭|父亲|母亲|求学|转折/u,
  library:
    /mentor|letters|writings|essay|lecture|interview|papers|influence|theory|model|framework|symmetry|read|reading|research style|scientific taste|思想|导师|书信|著作|访谈|演讲|论文|理论|模型|方法|影响|学术|品味/u,
  sensory_bias:
    /habit|liked|loved|hated|noticed|comfort|calm|disgust|texture|personality|习惯|偏好|厌恶|细节|性格|注意/u,
  logic_patterns:
    /method|habit|explained|argued|asked|question|plan|style|speech|lecture|writing|方法|论证|表达|风格|演讲|谈话/u,
  values_and_tradeoffs:
    /believed|insisted|advised|warned|emphasized|preferred|rather than|should|must|judgment|taste|direction|courage|principle|认为|主张|强调|坚持|应该|不应|判断|取舍|选择|方向|品味|原则/u
};

const SOURCE_TITLE_HINTS = {
  library: [
    { pattern: /letters|writings|selected papers|interview|lecture|essay|memoir/i, score: 5 },
    { pattern: /\u4e66\u4fe1|\u8457\u4f5c|\u8bbf\u8c08|\u6f14\u8bb2|\u6587\u96c6|\u56de\u5fc6/u, score: 5 }
  ],
  logic_patterns: [
    { pattern: /interview|speech|lecture|conversation|style|approach/i, score: 5 },
    { pattern: /访谈|演讲|对话|风格|方法/u, score: 5 }
  ],
  values_and_tradeoffs: [
    { pattern: /interview|speech|lecture|beliefs|principles|taste|style/i, score: 6 },
    { pattern: /访谈|演讲|品味|原则|取舍|价值/u, score: 6 }
  ]
};

const SOURCE_TIER_SCORES = {
  high: 4,
  medium: 1,
  low: -4
};

export function filterResultsForPersona({ personaName, aliases = [], assetKey, results }) {
  const normalizedResults = normalizeResearchResults({
    results,
    personaName,
    aliases,
    assetKey
  });
  const fullName = personaName.toLowerCase();
  const normalizedAliases = aliases.map((alias) => alias.toLowerCase());
  const tokens = personaName
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 1);
  const anchorToken = tokens[tokens.length - 1] ?? tokens[0] ?? fullName;

  const rankedResults = normalizedResults
    .map((result) => ({
      ...result,
      canonicalUrl: result.canonicalUrl ?? canonicalizeUrl(result.url),
      relevanceScore: scoreResult({
        result,
        fullName,
        aliases: normalizedAliases,
        anchorToken,
        assetKey
      })
    }))
    .filter((result) => result.relevanceScore > 0)
    .sort((left, right) => right.relevanceScore - left.relevanceScore);

  const dedupedResults = [];
  const seenUrls = new Set();
  const seenFingerprints = new Set();

  for (const result of rankedResults) {
    const urlKey = result.canonicalUrl;
    const fingerprint = fingerprintResult(result);

    if ((urlKey && seenUrls.has(urlKey)) || seenFingerprints.has(fingerprint)) {
      continue;
    }

    if (urlKey) {
      seenUrls.add(urlKey);
    }
    seenFingerprints.add(fingerprint);
    dedupedResults.push(result);
  }

  return dedupedResults.slice(0, 5);
}

function scoreResult({ result, fullName, aliases, anchorToken, assetKey }) {
  const haystack = `${result.searchText ?? ""} ${result.url ?? ""}`.toLowerCase();
  const titleHaystack = `${result.title ?? ""} ${result.url ?? ""}`;
  const titleLower = String(result.title ?? "").toLowerCase();
  const hasPersonaInTitle =
    titleLower.includes(fullName) ||
    (anchorToken ? titleLower.includes(anchorToken) : false) ||
    aliases.some((alias) => titleLower.includes(alias));
  let score = 0;

  if (haystack.includes(fullName)) {
    score += 6;
  }
  if (anchorToken && haystack.includes(anchorToken)) {
    score += 3;
  }
  for (const alias of aliases) {
    if (haystack.includes(alias)) {
      score += 4;
    }
  }

  score += SOURCE_TIER_SCORES[result.sourceTier] ?? 0;

  const markerPattern = ASSET_MARKERS[assetKey];
  if (markerPattern) {
    if (markerPattern.test(result.searchText ?? "")) {
      score += 5;
    } else if (assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns") {
      score -= 4;
    }
  }

  const assetBias = ASSET_BIASES[assetKey];
  if (assetBias) {
    for (const pattern of assetBias.positive) {
      if (pattern.test(result.searchText ?? "")) {
        score += 3;
      }
    }
    for (const pattern of assetBias.negative) {
      if (pattern.test(result.searchText ?? "")) {
        score -= 4;
      }
    }
  }

  for (const pattern of NOISE_PATTERNS) {
    if (pattern.test(haystack)) {
      score -= 5;
    }
  }

  if (/\.pdf\b|\/upload\/|download/i.test(haystack)) {
    score -= 6;
  }

  for (const rule of SOURCE_TITLE_HINTS[assetKey] ?? []) {
    if (rule.pattern.test(titleHaystack)) {
      score += rule.score;
    }
  }

  if (anchorToken && !haystack.includes(anchorToken)) {
    score -= 4;
  }

  if (assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns") {
    if (hasPersonaInTitle) {
      score += 3;
    } else {
      score -= 5;
    }
  }

  if ((assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns") && result.sourceTier === "low") {
    score -= 6;
  }

  if (result.rawContent) {
    score += 1;
  }

  return score;
}

function fingerprintResult(result) {
  return `${normalizeFingerprint(result.title)}::${normalizeFingerprint(result.summary).slice(0, 220)}`;
}

function normalizeFingerprint(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
