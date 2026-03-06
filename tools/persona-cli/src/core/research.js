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
