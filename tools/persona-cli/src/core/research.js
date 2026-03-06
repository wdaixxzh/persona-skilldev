const NOISE_PATTERNS = [
  /sign up for updates/i,
  /newsletter/i,
  /youtube/i,
  /instagram|facebook|linkedin|x\.com|twitter/i,
  /tickets|shop|podcast|event/i,
  /#\w+/,
  /\bblog\b/i,
  /\binstitute\b/i,
  /\breport\b/i
];

const BIBLIOGRAPHY_PATTERNS = [
  /^[A-Z]\s[A-Z]\s/,
  /\(\w+.*\d{4}\)/,
  /\bCambridge\b.*\d{4}/i
];

const ASSET_BIASES = {
  biography: {
    positive: [/biography|letters|history|childhood|life|legacy/i, /bbc|britannica|newyorker|st-andrews|writings/i],
    negative: [/quotes|kids|youtube/i]
  },
  library: {
    positive: [/letters|mentor|books|writings|notes|philosophy|science/i, /bbc|newyorker|marginalian|st-andrews/i],
    negative: [/kids|youtube/i]
  },
  sensory_bias: {
    positive: [/letters|quotes|imagination|habits|personality/i],
    negative: [/institute|report|newsletter/i]
  },
  logic_patterns: {
    positive: [/letters|notes|quote|rhetoric|style|speaking/i, /bbc|writings|classics|marginalian/i],
    negative: [/kids|youtube|event/i]
  },
  values_and_tradeoffs: {
    positive: [/letters|principle|truth|ambition|beliefs|discipline|biography/i, /bbc|newyorker|writings|marginalian|st-andrews/i],
    negative: [/quotes|kids|youtube|institute|report|event/i]
  }
};

export function filterResultsForPersona({ personaName, assetKey, results }) {
  const fullName = personaName.toLowerCase();
  const tokens = personaName
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 2);
  const anchorToken = tokens[tokens.length - 1] ?? tokens[0] ?? fullName;

  return results
    .map((result) => ({
      ...result,
      relevanceScore: scoreResult({ result, fullName, anchorToken, assetKey })
    }))
    .filter((result) => result.relevanceScore > 0)
    .sort((left, right) => right.relevanceScore - left.relevanceScore)
    .slice(0, 5);
}

function scoreResult({ result, fullName, anchorToken, assetKey }) {
  const haystack = `${result.title ?? ""} ${result.summary ?? ""} ${result.url ?? ""}`.toLowerCase();
  let score = 0;

  if (haystack.includes(fullName)) {
    score += 6;
  }
  if (anchorToken && haystack.includes(anchorToken)) {
    score += 3;
  }
  if (assetKey && haystack.includes(assetKey.replaceAll("_", " "))) {
    score += 1;
  }

  if (/biography|letters|history|mathematician|writer|engine|analytical/i.test(haystack)) {
    score += 2;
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

  for (const pattern of BIBLIOGRAPHY_PATTERNS) {
    if (pattern.test(result.summary ?? "")) {
      score -= 3;
    }
  }

  if (!haystack.includes(anchorToken)) {
    score -= 4;
  }

  return score;
}
