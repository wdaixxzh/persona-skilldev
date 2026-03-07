import { canonicalizeUrl } from "./utils.js";

const NOISE_PATTERNS = [
  /sign up for updates/i,
  /newsletter/i,
  /youtube/i,
  /instagram|facebook|linkedin|x\.com|twitter/i,
  /tickets|shop|podcast|event/i,
  /#\w+/,
  /\bblog\b/i,
  /\binstitute\b/i,
  /\breport\b/i,
  /wikimedia commons/i,
  /external links/i
];

const BIBLIOGRAPHY_PATTERNS = [/^[A-Z]\s[A-Z]\s/, /\(\w+.*\d{4}\)/, /\bCambridge\b.*\d{4}/i];

const ASSET_BIASES = {
  biography: {
    positive: [
      /biography|letters|history|childhood|life|legacy/i,
      /bbc|britannica|newyorker|st-andrews|writings/i,
      /生平|传记|早年|经历|人物|口述/i
    ],
    negative: [/quotes|kids|youtube/i, /百科专题|报名|课程|下载/i]
  },
  library: {
    positive: [
      /letters|mentor|books|writings|notes|philosophy|science/i,
      /bbc|newyorker|marginalian|st-andrews/i,
      /思想|方法|学术|导师|回忆|访谈/i
    ],
    negative: [/kids|youtube/i, /百科专题|报名|课程|下载/i]
  },
  sensory_bias: {
    positive: [/letters|quotes|imagination|habits|personality/i, /性格|习惯|喜好|厌恶|细节/i],
    negative: [/institute|report|newsletter/i, /机构|报告|简章/i]
  },
  logic_patterns: {
    positive: [
      /letters|notes|quote|rhetoric|style|speaking/i,
      /bbc|writings|classics|marginalian/i,
      /演讲|表达|论证|访谈|讲话|语录|讲课/i
    ],
    negative: [/kids|youtube|event/i, /活动|报名|课程/i]
  },
  values_and_tradeoffs: {
    positive: [
      /letters|beliefs|discipline|advised|insisted|emphasized|independent thinking|speech|lecture|interview/i,
      /bbc|newyorker|writings|marginalian|st-andrews/i,
      /价值观|原则|取舍|信念|判断|回忆|访谈|独立思考|学术态度|强调|主张|坚持|品味|方向|科学研究/i
    ],
    negative: [
      /quotes|kids|youtube|institute|report|event|wikiquote|wikimedia commons|external links|honors|awards|prize|biographical/i,
      /机构|课程|活动|简章/i
    ]
  }
};

const SOURCE_DOMAIN_BONUSES = [
  { pattern: /britannica\.com/i, score: 3 },
  { pattern: /\.edu(\.|\/|$)|\.ac\./i, score: 2 },
  { pattern: /ias\.edu|nankai\.edu\.cn/i, score: 3 }
];

const SOURCE_DOMAIN_PENALTIES = [
  { pattern: /wikiquote\.org/i, score: -12 },
  { pattern: /wikipedia\.org/i, score: -1.5 }
];

const SOURCE_TITLE_HINTS = {
  logic_patterns: [
    { pattern: /访谈|interview|对话|风格|品味|研究品味|speech|lecture/i, score: 6 },
    { pattern: /教育思想|style|approach|method/i, score: 4 }
  ],
  values_and_tradeoffs: [
    { pattern: /品味|风格|访谈|interview|对话|科学研究|taste|style/i, score: 6 },
    { pattern: /传统|独立思考|国家利益|中庸|conservative|revolutionary/i, score: 4 }
  ]
};

const ASSET_MARKERS = {
  biography:
    /born|childhood|family|mother|father|early|moved|war|mentor|formation|raised|生平|成长|早年|家庭|父亲|母亲|求学|战乱|转折/i,
  library:
    /mentor|book|books|influence|theory|model|framework|symmetry|read|reading|思想|导师|读书|理论|模型|方法|影响|学术/i,
  sensory_bias:
    /habit|liked|loved|hated|noticed|comfort|calm|disgust|texture|personality|习惯|喜好|厌恶|回忆|细节|性格|注意/i,
  logic_patterns:
    /method|habit|explained|argued|asked|question|plan|style|speech|lecture|read|writing|方法|习惯|解释|论证|表达|风格|讲课|演讲/i,
  values_and_tradeoffs:
    /believed|insisted|advised|warned|argued that|emphasized|preferred|rather than|should|must|independent thinking|judgment|taste|direction|courage|research style|scientific taste|认为|主张|强调|坚持|不要|应该|不应|独立思考|判断|取舍|选择|方向|品味|科学研究/i
};

export function filterResultsForPersona({ personaName, aliases = [], assetKey, results }) {
  const fullName = personaName.toLowerCase();
  const normalizedAliases = aliases.map((alias) => alias.toLowerCase());
  const tokens = personaName
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 2);
  const anchorToken = tokens[tokens.length - 1] ?? tokens[0] ?? fullName;

  const rankedResults = results
    .map((result) => ({
      ...result,
      canonicalUrl: canonicalizeUrl(result.url),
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
  const haystack = `${result.title ?? ""} ${result.summary ?? ""} ${result.url ?? ""}`.toLowerCase();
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
  if (assetKey && haystack.includes(assetKey.replaceAll("_", " "))) {
    score += 1;
  }

  if (/biography|letters|history|mathematician|writer|engine|analytical/i.test(haystack)) {
    score += 2;
  }

  const markerPattern = ASSET_MARKERS[assetKey];
  if (markerPattern) {
    if (markerPattern.test(haystack)) {
      score += 5;
    } else if (assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns") {
      score -= 4;
    }
  }

  const assetBias = ASSET_BIASES[assetKey];
  if (assetBias) {
    for (const pattern of assetBias.positive) {
      if (pattern.test(haystack)) {
        score += 3;
      }
    }
    for (const pattern of assetBias.negative) {
      if (pattern.test(haystack)) {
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

  if (/wikiquote has quotations related|wikimedia commons has media related|touching china annual person/i.test(haystack)) {
    score -= 14;
  }

  if (assetKey === "values_and_tradeoffs" && /honors|awards|honorary degrees|biographical|chief interest in two fields|theoretical physics were recognized/i.test(haystack)) {
    score -= 8;
  }

  for (const rule of SOURCE_DOMAIN_BONUSES) {
    if (rule.pattern.test(result.url ?? "")) {
      score += rule.score;
    }
  }

  for (const rule of SOURCE_DOMAIN_PENALTIES) {
    if (rule.pattern.test(result.url ?? "")) {
      score += rule.score;
    }
  }

  for (const rule of SOURCE_TITLE_HINTS[assetKey] ?? []) {
    if (rule.pattern.test(titleHaystack)) {
      score += rule.score;
    }
  }

  for (const pattern of BIBLIOGRAPHY_PATTERNS) {
    if (pattern.test(result.summary ?? "")) {
      score -= 3;
    }
  }

  if (anchorToken && !haystack.includes(anchorToken)) {
    score -= 4;
  }

  if (assetKey === "values_and_tradeoffs" || assetKey === "logic_patterns") {
    if (hasPersonaInTitle) {
      score += 3;
    } else {
      score -= 6;
    }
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
