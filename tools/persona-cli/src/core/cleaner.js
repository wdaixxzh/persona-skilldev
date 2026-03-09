import { containsCjk, trimExcerpt } from "./utils.js";

const HARD_JUNK_PATTERNS = [
  /title=[^ )\]]+/i,
  /action=edit/i,
  /edit section/i,
  /section=\d+/i,
  /https?:\/\/|https\b/i,
  /wikimedia commons|wikiquote|external links/i,
  /viewtype=html/i,
  /seed signals|source map|synthesis notes/i,
  /working synthesis/i,
  /_full-scale_[a-z0-9_]+/i
];

const SOFT_NOISE_PATTERNS = [
  /^working synthesis[:\s-]*/i,
  /^review and refine before treating this persona asset as canonical\.?\s*/i,
  /^current synthesis remains too thin.*$/i,
  /^no explicit evidence mapping was retained after refinement\.?\s*$/i,
  /this section already has .*?$/i,
  /^工作综合[:：]\s*/u,
  /^在进入定稿前仍需人工复核[:：]?\s*/u
];

const HEADLINE_PATTERNS = [
  / - by /i,
  /wikipedia|pekingnology|chinadaily|scientific american|new biography captures/i,
  /清华校友|科学网|百科|维基/i
];

const ATTRIBUTION_PATTERNS = [
  /^[A-Z][A-Za-z .'-]{1,48}\s(?:said|wrote|called|described|argued|explained|noted|observed)\b/i,
  /^according to\b/i,
  /^[\p{Script=Han}]{2,12}(?:表示|指出|认为|提到|写道|说过|曾说|强调)/u
];

const SENTENCE_SPLIT_PATTERN = /(?<=[.!?。！？])\s+/;
const COMMON_CHINESE_CHARACTERS = /[的一是在不了有人他她我你这那个们中大为上个国到说时要就出会可也后作里用道行所然家种事成方多经么学法都同现当没动面起看天分还进好小部其些主样理心前开因只从想实日军者意无力它与长把机公此已工使情明性知全三关点正业外将两高间由问最重并物手应战向头文体政美相见被利什二等产或新身果加斯月话合回特代内信表化老给世位次度门任常先海通教儿原东声提及比员解水名真论处走义各入几口认条平系气题活更别打女变四神总何电数安少报才结反受目太量再感建务做接必场件计管期市直德资命山金指克许统区保至队形社便空决治展马科司五基眼书非则听白却界达光放强即像难且权思王象完设式色路记南品住告类求据程北边死张该交规万取拉格望觉术领共确传师观清今切院让识候带争运笑飞风步改收根干造言联持组每济车亲极林服快办议往元英士证近失转夫令准布始怎呢存未远叫台单影具罗字爱击流备兵连调深商算质团集百需价花党华城石级整府离况亚请技际约示复病息究线似官火断精满支视消越器容照须九增研写称企八功吗包片史委乎查轻易早曾除农找装广显吧阿李标谈吃图念六引历首医局突专费号]/u;

export function cleanRefineEvidence({ evidence = [], sourceIds = [], sourceMap = new Map(), maxItems = 3 }) {
  const kept = [];
  const seen = new Set();

  for (const item of evidence) {
    const cleaned = cleanEvidenceItem(item);
    if (!cleaned) {
      continue;
    }

    const fingerprint = cleaned.toLowerCase();
    if (seen.has(fingerprint)) {
      continue;
    }

    seen.add(fingerprint);
    kept.push(cleaned);
    if (kept.length >= maxItems) {
      break;
    }
  }

  for (const sourceId of sourceIds) {
    if (kept.length >= maxItems) {
      break;
    }

    const source = sourceMap.get(sourceId);
    if (!source?.title) {
      continue;
    }

    const fallback = cleanEvidenceItem(`${source.title} [${source.id}]`);
    if (!fallback) {
      continue;
    }

    const fingerprint = fallback.toLowerCase();
    if (seen.has(fingerprint)) {
      continue;
    }

    seen.add(fingerprint);
    kept.push(fallback);
  }

  return kept.slice(0, maxItems);
}

export function cleanRefineSynthesis({
  sectionName,
  synthesis,
  evidence = [],
  preferredClaims = [],
  suppressedClaims = []
}) {
  const preferredSentences = preferredClaims
    .flatMap((item) => splitIntoSentences(cleanNoise(String(item ?? ""))))
    .filter((sentence) => sentence && !matchesSuppressed(sentence, suppressedClaims))
    .filter(isUsableSentence)
    .slice(0, 2);

  if (preferredSentences.length > 0) {
    return finalizeParagraph(preferredSentences.join(" "));
  }

  const synthesisSentences = splitIntoSentences(cleanNoise(String(synthesis ?? "")))
    .filter((sentence) => sentence && !matchesSuppressed(sentence, suppressedClaims))
    .filter(isUsableSentence)
    .filter(looksLikeAssertion)
    .filter((sentence) => !looksLikeLiteralAttribution(sentence))
    .slice(0, 3);

  if (synthesisSentences.length > 0) {
    return finalizeParagraph(synthesisSentences.join(" "));
  }

  const evidenceSentences = evidence
    .map((item) => stripSourceMarkers(item))
    .map((item) => cleanNoise(item))
    .flatMap((item) => splitIntoSentences(item))
    .filter((sentence) => sentence && !matchesSuppressed(sentence, suppressedClaims))
    .filter((sentence) => !looksLikeHeadline(sentence))
    .filter(isUsableSentence)
    .filter(looksLikeAssertion)
    .filter((sentence) => !looksLikeLiteralAttribution(sentence))
    .slice(0, 2);

  if (evidenceSentences.length > 0) {
    return finalizeParagraph(buildEvidenceFallback(sectionName, evidenceSentences));
  }

  if (suppressedClaims.length > 0) {
    return "Current evidence is too thin to support the stronger claim that verification flagged. Keep this section provisional until better support exists.";
  }

  return "Current synthesis remains too thin and should be reviewed manually before it becomes stable persona canon.";
}

export function cleanCompiledExcerpt(content, { maxLength = 700 } = {}) {
  const lines = String(content ?? "")
    .split("\n")
    .map((line) => cleanNoise(line))
    .filter(Boolean)
    .filter((line) => !looksLikeJunk(line));

  const limitedLines = [];
  let currentLength = 0;

  for (const line of lines) {
    const nextLength = currentLength + line.length + 1;
    if (limitedLines.length > 0 && nextLength > maxLength) {
      break;
    }

    limitedLines.push(line);
    currentLength = nextLength;
  }

  return trimExcerpt(limitedLines.join("\n"), maxLength);
}

function cleanEvidenceItem(content) {
  const cleaned = cleanNoise(stripSourceMarkers(String(content ?? "")));
  if (!cleaned || looksLikeJunk(cleaned)) {
    return null;
  }

  if (looksLikeHeadline(cleaned) && !looksLikeAssertion(cleaned)) {
    return null;
  }

  return trimExcerpt(cleaned, containsCjk(cleaned) ? 120 : 180);
}

function cleanNoise(content) {
  let cleaned = String(content ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\btitle=[^ )\]]+/gi, " ")
    .replace(/\baction=edit\b[^ )\]]*/gi, " ")
    .replace(/\bsection=\d+\b/gi, " ")
    .replace(/\bviewType=HTML\b/gi, " ")
    .replace(/_Full-scale_invasion_of_China/gi, " ")
    .replace(/\*+/g, " ")
    .replace(/^[\[\]()"'“”‘’]+|[\[\]()"'“”‘’]+$/g, " ")
    .replace(/^[^A-Za-z\p{Script=Han}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const pattern of SOFT_NOISE_PATTERNS) {
    cleaned = cleaned.replace(pattern, "").trim();
  }

  cleaned = cleaned
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  return cleaned;
}

function splitIntoSentences(content) {
  return String(content ?? "")
    .split(SENTENCE_SPLIT_PATTERN)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function looksLikeJunk(content) {
  const normalized = String(content ?? "").trim();
  if (!normalized) {
    return true;
  }

  if (HARD_JUNK_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return true;
  }

  if (looksLikeMojibakeCjk(normalized)) {
    return true;
  }

  const symbolCount = (normalized.match(/[=&_?[\]{}]/g) || []).length;
  if (symbolCount >= 3) {
    return true;
  }

  const lowercaseSlugRuns = normalized.match(/[a-z]+_[a-z0-9_]+/gi) || [];
  if (lowercaseSlugRuns.length > 0) {
    return true;
  }

  return false;
}

function isUsableSentence(sentence) {
  const normalized = String(sentence ?? "").trim();
  if (!normalized || looksLikeJunk(normalized)) {
    return false;
  }

  if (normalized.length < 18 || normalized.length > 360) {
    return false;
  }

  const digitCount = (normalized.match(/\d/g) || []).length;
  if (digitCount > 18) {
    return false;
  }

  return true;
}

function looksLikeHeadline(content) {
  const normalized = String(content ?? "").trim();
  if (!normalized) {
    return true;
  }

  if (HEADLINE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return true;
  }

  if (!/[.!?。！？]/.test(normalized) && normalized.length < 90) {
    const wordCount = normalized.split(/\s+/).filter(Boolean).length;
    if (wordCount <= 10) {
      return true;
    }
  }

  return false;
}

function looksLikeAssertion(content) {
  const normalized = String(content ?? "").trim();
  if (!normalized) {
    return false;
  }

  if (containsCjk(normalized)) {
    return !looksLikeMojibakeCjk(normalized);
  }

  return /\b(is|was|were|has|have|had|became|learned|valued|preferred|argued|said|wrote|saw|shaped|returned|combined|built|studied|treated|opposed|insisted|championed|described)\b/i.test(
    normalized
  );
}

function looksLikeLiteralAttribution(content) {
  const normalized = String(content ?? "").trim();
  if (!normalized) {
    return false;
  }

  return ATTRIBUTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

function looksLikeMojibakeCjk(content) {
  const normalized = String(content ?? "");
  const cjkChars = normalized.match(/\p{Script=Han}/gu) ?? [];
  if (cjkChars.length < 12) {
    return false;
  }

  const commonChars = normalized.match(COMMON_CHINESE_CHARACTERS) ?? [];
  const commonRatio = commonChars.length / cjkChars.length;
  return commonRatio < 0.08;
}

function matchesSuppressed(content, suppressedClaims) {
  const normalized = cleanNoise(content).toLowerCase();
  if (!normalized) {
    return false;
  }

  return suppressedClaims.some((claim) => {
    const cleanedClaim = cleanNoise(claim).toLowerCase();
    return cleanedClaim && normalized.includes(cleanedClaim.slice(0, Math.min(cleanedClaim.length, 28)));
  });
}

function stripSourceMarkers(content) {
  return String(content ?? "")
    .replace(/\[(S\d+)\]/g, "")
    .replace(/^(S\d+):\s*/i, "")
    .trim();
}

function finalizeParagraph(content) {
  return trimExcerpt(cleanNoise(content), containsCjk(content) ? 220 : 420);
}

function buildEnglishLead(sectionName, sentences) {
  const [first, ...rest] = sentences;
  switch (sectionName) {
    case "Priority Hierarchy":
      return `A more stable reading is that ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Conflict Rules":
      return `Under conflict, a more stable reading is that ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Acceptable Costs":
      return `A more stable reading is that the persona accepts ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Defaults Under Uncertainty":
      return `Under uncertainty, a more stable reading is that ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Speaking Rhythm":
      return `A more stable reading is that the speaking rhythm stays ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Decision Algorithm":
      return `A more stable reading is that the decision pattern favors ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Persuasion Style":
      return `A more stable reading is that persuasion tends to move through ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    case "Language Fingerprints":
      return `A more stable reading is that the language fingerprints carry ${lowercaseFirst(first)} ${rest.join(" ")}`.trim();
    default:
      return sentences.join(" ");
  }
}

function buildEvidenceFallback(sectionName, sentences) {
  if (containsCjk(sentences.join(" "))) {
    return sentences.join(" ");
  }

  return buildEnglishLead(sectionName, sentences);
}

function lowercaseFirst(content) {
  const value = String(content ?? "").trim();
  if (!value) {
    return value;
  }

  return `${value.slice(0, 1).toLowerCase()}${value.slice(1)}`;
}
