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
  /_full-scale_[a-z0-9_]+/i,
  /\u9996\u9875|\u76f8\u5173\u9605\u8bfb|\u76f8\u5173\u6587\u7ae0|\u8d23\u4efb\u7f16\u8f91|\u6765\u6e90[:\uff1a]/u
];

const SOFT_NOISE_PATTERNS = [
  /^working synthesis[:\s-]*/i,
  /^review and refine before treating this persona asset as canonical\.?\s*/i,
  /^current synthesis remains too thin.*$/i,
  /^no explicit evidence mapping was retained after refinement\.?\s*$/i,
  /this section already has .*?$/i,
  /^sources repeatedly frame the persona'?s formation around[:\s-]*/i,
  /^the clearest turning points? (?:cluster around|is)[:\s-]*/i,
  /^the emotional pattern repeatedly returns to[:\s-]*/i,
  /^across these experiences, the durable interpretation appears to be that[:\s-]*/i,
  /^the strongest recurring influences come from[:\s-]*/i,
  /^the research material points to durable mental models around[:\s-]*/i,
  /^the persona repeatedly returns to[:\s-]*/i,
  /^the clearest negative boundary is against[:\s-]*/i
];

const HEADLINE_PATTERNS = [
  / - by /i,
  /wikipedia|pekingnology|chinadaily|scientific american|new biography captures/i,
  /\u6e05\u534e\u6821\u53cb|\u79d1\u5b66\u7f51|\u767e\u79d1/i
];

const ATTRIBUTION_PATTERNS = [
  /^[A-Z][A-Za-z .'-]{1,48}\s(?:said|wrote|called|described|argued|explained|noted|observed)\b/i,
  /^according to\b/i,
  /^[\p{Script=Han}]{2,12}(?:\u8868\u793a|\u6307\u51fa|\u8ba4\u4e3a|\u63d0\u5230|\u5199\u9053|\u8bf4\u8fc7|\u66fe\u8bf4|\u5f3a\u8c03)/u
];

const SENTENCE_SPLIT_PATTERN = /(?<=[.!?。！？])\s+/;
const COMMON_CHINESE_CHARACTERS =
  /[\u7684\u4e00\u662f\u4e0d\u4e86\u5728\u4eba\u6709\u6211\u4ed6\u8fd9\u4e2a\u4eec\u4e2d\u6765\u4e0a\u5927\u4e3a\u548c\u56fd\u5730\u5230\u4ee5\u8bf4\u65f6\u8981\u5c31\u51fa\u4f1a\u53ef\u4e5f\u4f60\u5bf9\u751f\u80fd\u800c\u5b50\u90a3\u5f97\u4e8e\u7740\u4e0b\u81ea\u4e4b\u5e74\u8fc7\u53d1\u540e\u4f5c\u91cc\u7528\u9053\u884c\u6240\u7136\u5bb6\u79cd\u4e8b\u6210\u65b9\u591a\u7ecf\u4e48\u53bb\u6cd5\u5b66\u5982\u90fd\u540c\u73b0\u5f53\u6ca1\u52a8\u9762\u8d77\u770b\u5b9a\u5929\u5206\u8fd8\u8fdb\u597d\u5c0f\u90e8\u5176\u4e9b\u4e3b\u6837\u7406\u5fc3\u5979\u672c\u524d\u5f00\u4f46\u56e0\u53ea\u4ece\u60f3\u5b9e\u65e5\u519b\u8005\u610f\u65e0\u529b\u5b83\u4e0e\u957f\u628a\u673a\u5341\u6c11\u7b2c\u516c\u6b64\u5df2\u5de5\u4f7f\u60c5\u660e\u6027\u77e5\u5168\u4e09\u53c8\u5173\u70b9\u6b63\u4e1a\u5916\u5c06\u4e24\u9ad8\u95f4\u7531\u95ee\u5f88\u6700\u91cd\u5e76\u7269\u624b]/u;

const SECTION_RULES = {
  biography: {
    "Formation Arc": {
      required: /born|childhood|raised|grew up|family|mother|father|early|birth|\u751f\u4e8e|\u65e9\u5e74|\u6210\u957f|\u5bb6\u5ead|\u6bcd\u4eb2|\u7236\u4eb2/u,
      avoid: /married|wife|husband|father of three|honorary doctorate|award/i,
      lead: "The formation story consistently returns to"
    },
    "Turning Points": {
      required: /mentor|war|returned|studied|moved|published|joined|left|turned toward|\u6c42\u5b66|\u6218\u4e71|\u56de\u56fd|\u8f6c\u5411|\u5bfc\u5e08|\u53d1\u8868/u,
      avoid: /married|father of three|honorary doctorate|award|recognized by/i,
      lead: "The clearest turning point is"
    },
    "Recurring Wounds And Sources Of Pride": {
      required: /pressure|illness|loss|legacy|recognition|strain|pride|maligned|\u538b\u529b|\u75be\u75c5|\u5931\u53bb|\u8363\u8a89|\u575a\u6301|\u53d7\u632b/u,
      lead: "The emotional charge repeatedly gathers around"
    },
    "Enduring Interpretation Of Experience": {
      required: /believed|thought|interpreted|described|saw|wrote|\u8ba4\u4e3a|\u7406\u89e3|\u89e3\u91ca|\u770b\u5f85|\u5199\u9053/u,
      lead: "A durable reading of these experiences is that"
    }
  },
  library: {
    "Core Influences": {
      required: /mentor|teacher|book|books|letters|influence|institution|\u5bfc\u5e08|\u8001\u5e08|\u8457\u4f5c|\u9605\u8bfb|\u4e66\u4fe1|\u5f71\u54cd/u,
      avoid: /many advantages|get social|available online|published on|author central|update your books|profile picture|amazon/i,
      lead: "The strongest intellectual influences come from"
    },
    "Mental Models": {
      required: /model|theory|method|symmetry|logic|framework|taste|poetical science|\u6a21\u578b|\u7406\u8bba|\u65b9\u6cd5|\u5bf9\u79f0|\u6846\u67b6|\u54c1\u5473/u,
      avoid: /let'?s move on|many advantages|author central|update your books|amazon/i,
      lead: "The most stable mental model here is"
    },
    "Recurring References": {
      required: /letters|wrote|returned|described|called|quote|writing|\u4e66\u4fe1|\u5199\u9053|\u63d0\u5230|\u56de\u5230|\u53cd\u590d/u,
      avoid: /author central|update your books|amazon/i,
      lead: "The persona repeatedly returns to"
    },
    "Ideas Rejected Or Distrusted": {
      required: /rather than|against|distrust|rejected|instead|not|without|\u53cd\u5bf9|\u8b66\u60d5|\u62d2\u7edd|\u800c\u4e0d\u662f|\u4e0d\u613f/u,
      avoid: /author central|update your books|amazon/i,
      lead: "The clearest negative boundary is against"
    }
  }
};

const SECTION_MATCHERS = {
  biography: {
    "Formation Arc": {
      requiredAny: ["born", "childhood", "raised", "grew up", "family", "mother", "father", "early", "birth"],
      avoidAny: ["married", "wife", "husband", "father of three", "honorary doctorate", "award"]
    },
    "Turning Points": {
      requiredAny: ["mentor", "war", "returned", "studied", "moved", "published", "joined", "left", "turned toward"],
      avoidAny: ["outwardly", "married", "father of three", "honorary doctorate", "award", "recognized by"]
    },
    "Recurring Wounds And Sources Of Pride": {
      requiredAny: ["pressure", "illness", "loss", "legacy", "recognition", "strain", "pride", "maligned"]
    },
    "Enduring Interpretation Of Experience": {
      requiredAny: ["believed", "thought", "interpreted", "described", "saw", "wrote", "felt", "understood"]
    }
  },
  library: {
    "Core Influences": {
      requiredAny: ["mentor", "teacher", "book", "books", "letters", "influence", "institution"],
      avoidAny: ["author central", "update your books", "profile picture", "amazon", "best books", "many advantages"]
    },
    "Mental Models": {
      requiredAny: ["model", "theory", "framework", "symmetry", "logic", "taste", "poetical science"],
      avoidAny: ["author central", "update your books", "amazon", "let's move on", "many advantages"]
    },
    "Recurring References": {
      requiredAny: ["letters", "wrote", "returned", "described", "called", "quote", "writing"],
      avoidAny: ["author central", "update your books", "amazon", "best books"]
    },
    "Ideas Rejected Or Distrusted": {
      requiredAny: ["rather than", "against", "distrust", "rejected", "instead", "not ", "without"],
      avoidAny: ["author central", "update your books", "amazon", "best books"]
    }
  }
};

const GENERIC_SECTION_LEADS = {
  "Priority Hierarchy": "A more stable reading is that",
  "Conflict Rules": "Under conflict, a more stable reading is that",
  "Acceptable Costs": "A more stable reading is that the persona accepts",
  "Defaults Under Uncertainty": "Under uncertainty, a more stable reading is that",
  "Speaking Rhythm": "A more stable reading is that the speaking rhythm stays",
  "Decision Algorithm": "A more stable reading is that the decision pattern favors",
  "Persuasion Style": "A more stable reading is that persuasion tends to move through",
  "Language Fingerprints": "A more stable reading is that the language fingerprints carry"
};

export function cleanRefineEvidence({
  assetKey = null,
  sectionName = "",
  evidence = [],
  sourceIds = [],
  sourceMap = new Map(),
  maxItems = 3
}) {
  const kept = [];
  const seen = new Set();

  for (const item of evidence) {
    for (const cleaned of extractCandidateSentences(item, { assetKey, sectionName })) {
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

    if (kept.length >= maxItems) {
      break;
    }
  }

  for (const sourceId of sourceIds) {
    if (kept.length >= maxItems) {
      break;
    }

    const source = sourceMap.get(sourceId);
    const candidates =
      assetKey === "biography" || assetKey === "library"
        ? [source?.summary]
        : [source?.summary, source?.title];

    for (const candidate of candidates) {
      for (const cleaned of extractCandidateSentences(candidate, { assetKey, sectionName })) {
        const fingerprint = cleaned.toLowerCase();
        if (seen.has(fingerprint)) {
          continue;
        }

        seen.add(fingerprint);
        kept.push(cleaned);
        break;
      }

      if (kept.length >= maxItems) {
        break;
      }
    }
  }

  return kept.slice(0, maxItems);
}

export function cleanRefineSynthesis({
  assetKey = null,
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
    .filter((sentence) => matchesSectionRule(assetKey, sectionName, sentence))
    .slice(0, 2);

  if (preferredSentences.length > 0) {
    return finalizeParagraph(buildSectionSummary(assetKey, sectionName, preferredSentences));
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
    .filter((sentence) => matchesSectionRule(assetKey, sectionName, sentence))
    .slice(0, 2);

  if (evidenceSentences.length > 0) {
    return finalizeParagraph(buildSectionSummary(assetKey, sectionName, evidenceSentences));
  }

  const synthesisSentences = splitIntoSentences(cleanNoise(String(synthesis ?? "")))
    .filter((sentence) => sentence && !matchesSuppressed(sentence, suppressedClaims))
    .filter(isUsableSentence)
    .filter(looksLikeAssertion)
    .filter((sentence) => !looksLikeLiteralAttribution(sentence))
    .filter((sentence) => matchesSectionRule(assetKey, sectionName, sentence))
    .slice(0, 3);

  if (synthesisSentences.length > 0) {
    return finalizeParagraph(buildSectionSummary(assetKey, sectionName, synthesisSentences));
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

function extractCandidateSentences(content, { assetKey, sectionName }) {
  const normalized = cleanNoise(stripSourceMarkers(String(content ?? "")));
  if (!normalized || looksLikeJunk(normalized)) {
    return [];
  }

  const sentences = splitIntoSentences(normalized);
  const candidates = sentences.length > 0 ? sentences : [normalized];

  return candidates
    .map((sentence) => cleanEvidenceItem(sentence))
    .filter(Boolean)
    .filter((sentence) => matchesSectionRule(assetKey, sectionName, sentence))
    .slice(0, 2);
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
  return commonChars.length / cjkChars.length < 0.18;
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

function matchesSectionRule(assetKey, sectionName, sentence) {
  if (!assetKey || !sectionName) {
    return true;
  }

  const haystack = String(sentence ?? "").toLowerCase();
  const matcher = SECTION_MATCHERS[assetKey]?.[sectionName];
  if (matcher) {
    if (matcher.avoidAny?.some((token) => haystack.includes(token))) {
      return false;
    }

    if (matcher.requiredAny?.some((token) => haystack.includes(token))) {
      return true;
    }

    return false;
  }

  const rule = SECTION_RULES[assetKey]?.[sectionName];
  if (!rule) {
    return true;
  }

  if (rule.avoid && rule.avoid.test(sentence)) {
    return false;
  }

  if (rule.required && !rule.required.test(sentence)) {
    return false;
  }

  return true;
}

function buildSectionSummary(assetKey, sectionName, sentences) {
  const uniqueSentences = dedupeSentences(sentences);
  const fragments = uniqueSentences
    .map((sentence) => distillFragment(sentence))
    .filter(Boolean)
    .slice(0, 2);

  if (fragments.length === 0) {
    return uniqueSentences.join(" ");
  }

  const lead =
    SECTION_RULES[assetKey]?.[sectionName]?.lead ??
    GENERIC_SECTION_LEADS[sectionName] ??
    "A more stable reading is that";

  if (containsCjk(fragments.join(" "))) {
    return fragments.join("；");
  }

  return `${lead} ${fragments.join("; ")}.`;
}

function distillFragment(sentence) {
  const normalized = cleanNoise(sentence)
    .replace(/^(and|but|however|still|yet|therefore)\s+/i, "")
    .replace(/^later in life[, ]*/i, "")
    .replace(/^this autobiography\/biography.*$/i, "")
    .trim();

  if (!normalized) {
    return "";
  }

  const clauses = containsCjk(normalized) ? normalized.split(/[，；。]/) : normalized.split(/[,:;]/);
  const picked = clauses
    .map((clause) => clause.trim())
    .find((clause) => clause.length >= (containsCjk(normalized) ? 10 : 24));

  return trimExcerpt(picked || normalized, containsCjk(normalized) ? 90 : 140);
}

function dedupeSentences(sentences) {
  const seen = new Set();
  const deduped = [];

  for (const sentence of sentences) {
    const key = distillFragment(sentence).toLowerCase();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(sentence);
  }

  return deduped;
}
