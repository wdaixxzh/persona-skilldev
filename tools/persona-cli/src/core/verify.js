import path from "node:path";
import { ASSET_DEFINITIONS } from "./assets.js";
import { parseAssetDocument } from "./asset-document.js";
import {
  containsCjk,
  ensureDir,
  fileExists,
  readJson,
  readText,
  toIsoString,
  trimExcerpt,
  writeJson,
  writeText
} from "./utils.js";

export const DEFAULT_VERIFY_ASSET_KEYS = ["values_and_tradeoffs", "logic_patterns"];

const VALID_VERIFY_ASSET_SELECTORS = new Set(["default", "all"]);
const PRIMARY_SOURCE_PATTERNS = [/nobelprize\.org/i, /ias\.edu/i, /\.edu\//i, /\.gov\//i, /interview/i];
const LOW_CONFIDENCE_SOURCE_PATTERNS = [
  /wikipedia\.org/i,
  /academia\.edu/i,
  /substack\.com/i,
  /blog/i,
  /wordpress/i
];
export function resolveVerifyAssetKeys(requestedAssets = null) {
  const normalized = String(requestedAssets ?? "default")
    .trim()
    .toLowerCase();

  if (!normalized || normalized === "default") {
    return [...DEFAULT_VERIFY_ASSET_KEYS];
  }

  if (VALID_VERIFY_ASSET_SELECTORS.has(normalized) && normalized === "all") {
    return ASSET_DEFINITIONS.map((asset) => asset.key);
  }

  const requested = normalized
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const validKeys = new Set(ASSET_DEFINITIONS.map((asset) => asset.key));

  return [...new Set(requested.filter((item) => validKeys.has(item)))];
}

export async function verifyPersona({ personaDir, manifest, assetKeys = DEFAULT_VERIFY_ASSET_KEYS }) {
  const sourceCatalog = (await readJson(path.join(personaDir, "sources", "research.json"), [])) ?? [];
  const verificationDir = path.join(personaDir, "verification");
  const warnings = [];
  const details = [];
  const verifiedAssets = {};
  const totals = {
    source_backed: 0,
    source_consistent: 0,
    weakly_supported: 0,
    unsupported: 0,
    model_only: 0
  };
  const primaryVerifiedAssets = [];

  for (const assetKey of assetKeys) {
    const asset = ASSET_DEFINITIONS.find((item) => item.key === assetKey);
    if (!asset) {
      warnings.push(`Skipped unknown asset key: ${assetKey}`);
      continue;
    }

    const assetPath = path.join(personaDir, asset.fileName);
    if (!(await fileExists(assetPath))) {
      warnings.push(`Skipped missing asset file: ${asset.fileName}`);
      continue;
    }

    const rawContent = await readText(assetPath);
    const document = parseAssetDocument(rawContent);
    const report = verifyAsset({
      asset,
      document,
      sourceCatalog,
      manifest
    });

    verifiedAssets[asset.key] = report;
    primaryVerifiedAssets.push(asset.key);
    incrementTotals(totals, report.totals);
    details.push(
      `${asset.fileName}: ${report.status} (${report.claims.length} claims, ${report.matchedSourceCount} matched source refs)`
    );
  }

  const overallStatus = summarizeStatus({
    claims: Object.values(verifiedAssets).flatMap((assetReport) => assetReport.claims)
  });
  const summary = buildVerificationSummary(overallStatus, totals);
  const nextActions = buildVerificationNextActions({
    overallStatus,
    totals,
    hasSources: sourceCatalog.length > 0
  });
  const timestamp = toIsoString();
  const verificationPayload = {
    persona: manifest.name,
    slug: manifest.slug,
    createdAt: timestamp,
    overallStatus,
    summary,
    totals,
    assets: verifiedAssets,
    nextActions
  };

  await ensureDir(verificationDir);
  await writeJson(path.join(verificationDir, "verification.json"), verificationPayload);
  await writeText(
    path.join(verificationDir, "verification.md"),
    renderVerificationMarkdown({
      manifest,
      verification: verificationPayload
    })
  );

  manifest.verification = {
    overallStatus,
    verifiedAssets: primaryVerifiedAssets,
    weakClaims: totals.weakly_supported,
    unsupportedClaims: totals.unsupported,
    modelOnlyClaims: totals.model_only,
    lastVerifiedAt: timestamp,
    summary,
    jsonPath: path.join("verification", "verification.json"),
    markdownPath: path.join("verification", "verification.md")
  };
  manifest.nextActions = nextActions;

  return {
    ok: true,
    summary,
    details,
    warnings,
    data: {
      personaDir,
      verificationPath: path.join(verificationDir, "verification.json"),
      markdownPath: path.join(verificationDir, "verification.md"),
      verification: verificationPayload
    }
  };
}

function verifyAsset({ asset, document, sourceCatalog, manifest }) {
  const assetSources = buildAssetSources({
    assetKey: asset.key,
    document,
    sourceCatalog
  });
  const sourceById = new Map(assetSources.map((source) => [source.id, source]));
  const sections = [];
  const allClaims = [];
  const matchedSourceIds = new Set();

  for (const sectionName of asset.sections) {
    const section = document.sections.get(sectionName) ?? {
      synthesis: "",
      evidence: [],
      sourceIds: []
    };
    const claims = extractClaims(section.synthesis);
    const evaluatedClaims =
      claims.length > 0
        ? claims.map((claimText) =>
            evaluateClaim({
              claimText,
              section,
              sourceById,
              assetSources,
              manifest
            })
          )
        : [
            {
              text: "(empty section)",
              status: assetSources.length === 0 ? "model_only" : "unsupported",
              matchedSourceIds: [],
              reason:
                assetSources.length === 0
                  ? "No external source set exists for this asset yet."
                  : "Section synthesis is empty, so the verifier cannot map any claim."
            }
          ];

    for (const claim of evaluatedClaims) {
      allClaims.push(claim);
      for (const sourceId of claim.matchedSourceIds) {
        matchedSourceIds.add(sourceId);
      }
    }

    sections.push({
      name: sectionName,
      status: summarizeStatus({ claims: evaluatedClaims }),
      claimCount: evaluatedClaims.length,
      claims: evaluatedClaims
    });
  }

  return {
    title: asset.title,
    status: summarizeStatus({ claims: allClaims }),
    matchedSourceCount: matchedSourceIds.size,
    matchedSourceIds: [...matchedSourceIds],
    claims: allClaims,
    sections,
    totals: countClaimStatuses(allClaims)
  };
}

function buildAssetSources({ assetKey, document, sourceCatalog }) {
  const collected = new Map();
  const sourceIds = new Set(document.sourceMap.keys());

  for (const source of sourceCatalog) {
    if (source.assetKeys?.includes(assetKey)) {
      collected.set(source.id, normalizeSource(source));
    }
  }

  for (const sourceId of sourceIds) {
    if (collected.has(sourceId)) {
      continue;
    }

    const inlineSource = document.sourceMap.get(sourceId);
    if (!inlineSource) {
      continue;
    }

    collected.set(sourceId, normalizeSource(inlineSource));
  }

  return [...collected.values()];
}

function normalizeSource(source) {
  return {
    id: source.id,
    title: source.title ?? "Untitled",
    url: source.url ?? "",
    summary: source.summary ?? source.title ?? "",
    quality: classifySourceQuality(source)
  };
}

function classifySourceQuality(source) {
  const url = String(source.url ?? "");
  const title = String(source.title ?? "");

  if (LOW_CONFIDENCE_SOURCE_PATTERNS.some((pattern) => pattern.test(url) || pattern.test(title))) {
    return "low";
  }
  if (PRIMARY_SOURCE_PATTERNS.some((pattern) => pattern.test(url) || pattern.test(title))) {
    return "high";
  }
  return "medium";
}

function extractClaims(synthesis) {
  const cleanedSynthesis = normalizeClaimText(synthesis);
  const sentences = splitIntoSentences(cleanedSynthesis).filter(isUsableClaim);

  if (sentences.length === 0) {
    const trimmed = trimExcerpt(cleanedSynthesis, 260);
    return trimmed ? [trimmed] : [];
  }

  return sentences.slice(0, 3);
}

function evaluateClaim({ claimText, section, sourceById, assetSources, manifest }) {
  const sectionSourceIds = [...new Set(section.sourceIds ?? [])];
  const scopedSources =
    sectionSourceIds.length > 0
      ? sectionSourceIds.map((sourceId) => sourceById.get(sourceId)).filter(Boolean)
      : assetSources;

  if (scopedSources.length === 0) {
    return {
      text: claimText,
      status: "model_only",
      matchedSourceIds: [],
      reason:
        manifest.extractionStrategy?.resolvedMode === "model-first"
          ? "This asset currently depends on model-first drafting and has not been externally verified."
          : "No relevant source map exists for this claim yet."
    };
  }

  const claimTokens = tokenize(claimText);
  const evidenceHits = (section.evidence ?? [])
    .map((evidence) => {
      const sourceIds = extractSourceIds(evidence);
      const matchedSourceId = sourceIds.find((sourceId) => sourceById.has(sourceId)) ?? sourceIds[0] ?? null;
      return {
        sourceId: matchedSourceId,
        score: scoreOverlap(claimTokens, tokenize(stripSourceMarkers(evidence))),
        direct: true
      };
    })
    .filter((hit) => hit.score > 0);
  const sourceHits = scopedSources
    .map((source) => ({
      sourceId: source.id,
      score: scoreOverlap(claimTokens, tokenize(`${source.title} ${source.summary}`)),
      quality: source.quality,
      direct: false
    }))
    .filter((hit) => hit.score > 0);

  const mergedHits = [...evidenceHits, ...sourceHits].sort((left, right) => right.score - left.score);
  const matchedSourceIds = [
    ...new Set(mergedHits.map((hit) => hit.sourceId).filter(Boolean))
  ].slice(0, 3);
  const bestDirectEvidence = evidenceHits[0]?.score ?? 0;
  const bestSourceHit = sourceHits[0]?.score ?? 0;
  const bestQuality = sourceById.get(matchedSourceIds[0])?.quality ?? "medium";
  const multiSourceSupport = matchedSourceIds.length >= 2;

  if (bestDirectEvidence >= 0.46 || (bestSourceHit >= 0.4 && bestQuality !== "low")) {
    return {
      text: claimText,
      status: "source_backed",
      matchedSourceIds,
      reason: "This claim maps cleanly to the current evidence or source summaries."
    };
  }

  if (
    (multiSourceSupport && bestSourceHit >= 0.18) ||
    (bestSourceHit >= 0.26 && bestQuality === "high")
  ) {
    return {
      text: claimText,
      status: "source_consistent",
      matchedSourceIds,
      reason: "This claim is not directly quoted, but multiple available sources support the synthesis."
    };
  }

  if (bestSourceHit >= 0.11 || bestDirectEvidence >= 0.14 || matchedSourceIds.length > 0) {
    return {
      text: claimText,
      status: "weakly_supported",
      matchedSourceIds,
      reason:
        bestQuality === "low"
          ? "The claim rests mostly on low-confidence or second-hand material."
          : "The claim has some support, but the current source set is still too thin for strong confidence."
    };
  }

  return {
    text: claimText,
    status: "unsupported",
    matchedSourceIds: [],
    reason: "The current source set does not justify this claim strongly enough."
  };
}

function renderVerificationMarkdown({ manifest, verification }) {
  const lines = [
    `# Verification Report: ${manifest.name}`,
    "",
    `- Overall status: ${verification.overallStatus}`,
    `- Summary: ${verification.summary}`,
    `- Created at: ${verification.createdAt}`,
    ""
  ];

  for (const [assetKey, assetReport] of Object.entries(verification.assets)) {
    lines.push(`## ${assetKey}`);
    lines.push("");
    lines.push(`- Status: ${assetReport.status}`);
    lines.push(`- Claim count: ${assetReport.claims.length}`);
    lines.push(`- Matched source refs: ${assetReport.matchedSourceCount}`);
    lines.push("");

    for (const section of assetReport.sections) {
      lines.push(`### ${section.name}`);
      lines.push("");
      lines.push(`- Status: ${section.status}`);

      for (const claim of section.claims) {
        lines.push(`- ${claim.status}: ${claim.text}`);
        lines.push(`  - Reason: ${claim.reason}`);
        if (claim.matchedSourceIds.length > 0) {
          lines.push(`  - Sources: ${claim.matchedSourceIds.join(", ")}`);
        }
      }
      lines.push("");
    }
  }

  lines.push("## Next Actions");
  lines.push("");
  for (const action of verification.nextActions) {
    lines.push(`- ${action}`);
  }
  lines.push("");

  return `${lines.join("\n").trim()}\n`;
}

function buildVerificationSummary(overallStatus, totals) {
  switch (overallStatus) {
    case "verified":
      return "Verification completed. The audited claims are strongly supported by the current source set.";
    case "partial":
      return `Verification completed with mixed confidence. ${totals.weakly_supported} weak claims and ${totals.model_only} model-only claims still need follow-up.`;
    case "model_only":
      return "Verification completed, but the audited assets still rely entirely on model-first claims without external source confirmation.";
    case "weak":
      return `Verification completed, but ${totals.weakly_supported} weak claims and ${totals.unsupported} unsupported claims still limit trust.`;
    default:
      return "Verification completed, but the current source set is still too thin to support the audited claims.";
  }
}

function buildVerificationNextActions({ overallStatus, totals, hasSources }) {
  const actions = [];

  if (overallStatus === "verified") {
    actions.push("The audited assets are strong enough to use as long-lived persona material.");
  } else if (overallStatus === "model_only") {
    actions.push("The audited assets are still model-only drafts. Treat them as provisional until search verification exists.");
  } else {
    actions.push("Review the weak and unsupported claims in verification.md before treating the persona as canonical.");
  }

  if (!hasSources || totals.model_only > 0) {
    actions.push("If you need external traceability, rerun extract with --strategy hybrid --resume and then verify again.");
  }

  if (totals.weakly_supported > 0 || totals.unsupported > 0) {
    actions.push("Use refine to tighten the audited assets after deciding which weak claims should survive.");
  }

  actions.push("Run compile when you are comfortable with the current verification status.");
  return actions;
}

function summarizeStatus({ claims }) {
  if (!claims || claims.length === 0) {
    return "unsupported";
  }

  const totals = countClaimStatuses(claims);
  if (totals.unsupported > 0) {
    return totals.source_backed + totals.source_consistent > 0 ? "weak" : "unsupported";
  }
  if (totals.weakly_supported > 0) {
    return "weak";
  }
  if (totals.model_only > 0 && totals.source_backed + totals.source_consistent === 0) {
    return "model_only";
  }
  if (totals.model_only > 0) {
    return "partial";
  }
  if (totals.source_backed + totals.source_consistent === claims.length) {
    return "verified";
  }
  return "partial";
}

function countClaimStatuses(claims) {
  const counts = {
    source_backed: 0,
    source_consistent: 0,
    weakly_supported: 0,
    unsupported: 0,
    model_only: 0
  };

  for (const claim of claims) {
    if (counts[claim.status] !== undefined) {
      counts[claim.status] += 1;
    }
  }

  return counts;
}

function incrementTotals(target, source) {
  for (const key of Object.keys(target)) {
    target[key] += source[key] ?? 0;
  }
}

function splitIntoSentences(content) {
  return String(content ?? "")
    .split(/(?<=[.!?。！？])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function isUsableClaim(sentence) {
  const normalized = String(sentence ?? "").trim();
  if (normalized.length < 20 || normalized.length > 320) {
    return false;
  }
  if (
    /placeholder|replace this placeholder|current synthesis remains too thin|current evidence is too thin|keep this section provisional until better support exists/i.test(
      normalized
    )
  ) {
    return false;
  }
  return true;
}

function stripSourceMarkers(content) {
  return String(content ?? "")
    .replace(/\[(S\d+)\]/g, "")
    .replace(/^(S\d+):\s*/i, "")
    .trim();
}

function extractSourceIds(content) {
  const matches = String(content ?? "").match(/\bS\d+\b/g);
  return matches ? [...new Set(matches)] : [];
}

function tokenize(content) {
  const normalized = normalizeClaimText(content)
    .toLowerCase()
    .replace(/\r\n/g, "\n")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const tokens = [];
  const latinWords = normalized.match(/[\p{Script=Latin}\p{N}]{3,}/gu) ?? [];
  tokens.push(...latinWords);

  if (containsCjk(content)) {
    const hanSequences = String(content ?? "").match(/[\p{Script=Han}]{2,}/gu) ?? [];
    for (const sequence of hanSequences) {
      for (let index = 0; index < sequence.length - 1; index += 1) {
        tokens.push(sequence.slice(index, index + 2));
      }
    }
  }

  return [...new Set(tokens)];
}

function scoreOverlap(leftTokens, rightTokens) {
  if (leftTokens.length === 0 || rightTokens.length === 0) {
    return 0;
  }

  const rightSet = new Set(rightTokens);
  const shared = leftTokens.filter((token) => rightSet.has(token)).length;

  if (shared === 0) {
    return 0;
  }

  return Number((shared / Math.max(leftTokens.length, 1)).toFixed(2));
}

function normalizeClaimText(content) {
  return String(content ?? "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/TODO/gi, " ")
    .replace(
      /Current evidence is too thin to support the stronger claim that verification flagged\. Keep this section provisional until better support exists\./gi,
      " "
    )
    .replace(/Current synthesis remains too thin and should be reviewed manually before it becomes stable persona canon\./gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
