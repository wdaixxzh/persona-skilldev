import { ASSET_DEFINITIONS } from "./assets.js";
import { toIsoString } from "./utils.js";

const CORE_PROMOTION_KEYS = ["library", "values_and_tradeoffs", "logic_patterns"];
const PROMOTABLE_ASSET_THRESHOLDS = {
  biography: 0.55,
  library: 0.75,
  sensory_bias: 0.55,
  logic_patterns: 0.55,
  values_and_tradeoffs: 0.75
};

export async function promotePersona({ manifest, validation }) {
  const blockedBy = [];
  const warnings = [];
  const details = [];
  const nextActions = [];
  const verification = manifest.verification ?? {};
  const promotedAssetKeys = resolvePromotedAssets(manifest);

  for (const asset of ASSET_DEFINITIONS) {
    const state = manifest.assets?.[asset.key];
    if (!state || state.status === "missing") {
      blockedBy.push(`missing_asset:${asset.key}`);
    }
  }

  if (!validation.skeletonStable) {
    blockedBy.push("skeleton_not_stable");
  }

  for (const assetKey of CORE_PROMOTION_KEYS) {
    const state = manifest.assets?.[assetKey];
    if (!state || ["missing", "stub", "needs_research"].includes(state.status)) {
      blockedBy.push(`core_asset_incomplete:${assetKey}`);
    }
  }

  if ((manifest.refinementHistory ?? []).length === 0) {
    blockedBy.push("no_refinement_history");
  }

  if (!Object.values(validation.compilerReadiness ?? {}).some((value) => value !== "blocked")) {
    blockedBy.push("compiler_readiness_blocked");
  }

  if (verification.overallStatus === "not_run" || !verification.lastVerifiedAt) {
    blockedBy.push("missing_verification");
  } else if (verification.overallStatus !== "verified") {
    blockedBy.push(`verification_status:${verification.overallStatus}`);
  }

  if ((verification.unsupportedClaims ?? 0) > 0) {
    blockedBy.push("unsupported_claims_remaining");
  }

  if ((verification.weakClaims ?? 0) > 0) {
    blockedBy.push("weak_claims_remaining");
  }

  if (manifest.extractionStrategy?.resolvedMode === "model-first" && verification.overallStatus === "not_run") {
    blockedBy.push("model_first_requires_verification");
  }

  const dedupedBlockedBy = [...new Set(blockedBy)];
  const timestamp = toIsoString();
  const basis = buildPromotionBasis({
    manifest,
    validation,
    promotedAssetKeys
  });

  if (dedupedBlockedBy.length > 0) {
    manifest.promotion = {
      ...(manifest.promotion ?? {}),
      status: "blocked",
      promotedAt: manifest.promotion?.promotedAt ?? null,
      lastEvaluatedAt: timestamp,
      promotedAssets: manifest.promotion?.promotedAssets ?? [],
      verificationStatus: verification.overallStatus ?? "not_run",
      validationSummary: validation.summary,
      basis,
      blockedBy: dedupedBlockedBy,
      summary: "Persona is not ready for promotion yet."
    };
    manifest.status = manifest.promotion?.promotedAt ? "promoted" : "draft";
    manifest.nextActions = buildPromotionNextActions(dedupedBlockedBy);

    details.push(`Promotion blocked by: ${dedupedBlockedBy.join(", ")}`);
    warnings.push(
      "Promotion only elevates personas whose hard skeleton is stable and whose verification report has no weak or unsupported claims."
    );

    return {
      ok: false,
      promoted: false,
      summary: `Persona is not ready for promotion yet.`,
      details,
      warnings,
      blockedBy: dedupedBlockedBy,
      nextActions: manifest.nextActions,
      promotionRecord: manifest.promotion
    };
  }

  for (const asset of ASSET_DEFINITIONS) {
    const shouldPromote = promotedAssetKeys.includes(asset.key);
    manifest.assets[asset.key] = {
      ...manifest.assets[asset.key],
      promotionStatus: shouldPromote ? "promoted" : "not_promoted",
      promotedAt: shouldPromote ? timestamp : manifest.assets[asset.key]?.promotedAt ?? null
    };
  }

  manifest.promotion = {
    status: "promoted",
    promotedAt: timestamp,
    lastEvaluatedAt: timestamp,
    promotedAssets: promotedAssetKeys,
    verificationStatus: verification.overallStatus ?? "not_run",
    validationSummary: validation.summary,
    basis,
    blockedBy: [],
    summary: `Persona was promoted for long-lived reuse on ${timestamp}.`
  };
  manifest.status = "promoted";
  manifest.nextActions = [
    "Compile prompts from the promoted persona without treating it as a provisional-only draft.",
    "If you materially change promoted assets later, rerun verify and promote again to refresh trust."
  ];

  details.push(`Promoted assets: ${promotedAssetKeys.join(", ")}`);
  details.push(`Verification status: ${verification.overallStatus ?? "not_run"}`);
  details.push(`Validation summary: ${validation.summary}`);

  if (promotedAssetKeys.length < ASSET_DEFINITIONS.length) {
    warnings.push("Some supporting assets remain unpromoted; treat them as texture rather than hard canon.");
  }

  return {
    ok: true,
    promoted: true,
    summary: `Promoted ${manifest.name} for long-lived reuse.`,
    details,
    warnings,
    blockedBy: [],
    nextActions: manifest.nextActions,
    promotionRecord: manifest.promotion
  };
}

function resolvePromotedAssets(manifest) {
  return ASSET_DEFINITIONS.filter((asset) => {
    const state = manifest.assets?.[asset.key];
    if (!state) {
      return false;
    }

    if (["missing", "stub", "needs_research"].includes(state.status)) {
      return false;
    }

    const threshold = PROMOTABLE_ASSET_THRESHOLDS[asset.key] ?? 0.55;
    return (state.completeness ?? 0) >= threshold;
  }).map((asset) => asset.key);
}

function buildPromotionBasis({ manifest, validation, promotedAssetKeys }) {
  return [
    `verification:${manifest.verification?.overallStatus ?? "not_run"}`,
    `weakClaims:${manifest.verification?.weakClaims ?? 0}`,
    `unsupportedClaims:${manifest.verification?.unsupportedClaims ?? 0}`,
    `skeletonStable:${validation.skeletonStable}`,
    `softTissueReady:${validation.softTissueReady}`,
    `refinementHistory:${(manifest.refinementHistory ?? []).length}`,
    `promotedAssets:${promotedAssetKeys.join(",") || "none"}`
  ];
}

function buildPromotionNextActions(blockedBy) {
  const actions = [];

  if (blockedBy.some((code) => code === "missing_verification" || code.startsWith("verification_status:"))) {
    actions.push("Run verify to produce a fresh support report before trying to promote this persona.");
  }

  if (blockedBy.includes("weak_claims_remaining") || blockedBy.includes("unsupported_claims_remaining")) {
    actions.push("Run refine --from-verification to clean the remaining weak or unsupported claims, then rerun verify.");
  }

  if (blockedBy.includes("skeleton_not_stable") || blockedBy.some((code) => code.startsWith("core_asset_incomplete:"))) {
    actions.push("Strengthen the skeleton assets, especially library and values_and_tradeoffs, before trying promotion again.");
  }

  if (blockedBy.includes("no_refinement_history")) {
    actions.push("Run refine at least once so promotion is based on something tighter than raw extraction output.");
  }

  if (actions.length === 0) {
    actions.push("Review the current persona state and rerun promote after closing the blocking gaps.");
  }

  return actions;
}
