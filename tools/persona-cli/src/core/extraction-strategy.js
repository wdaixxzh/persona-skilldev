const VALID_STRATEGIES = new Set(["auto", "model-first", "search-first", "hybrid"]);
const VALID_SUBJECT_TYPES = new Set(["auto", "public-figure", "private-person", "fictional"]);

export function resolveExtractionStrategy({ requestedMode = "auto", subjectType = "auto" }) {
  const normalizedRequestedMode = normalizeValue(requestedMode, VALID_STRATEGIES, "auto");
  const normalizedSubjectType = normalizeValue(subjectType, VALID_SUBJECT_TYPES, "auto");

  let resolvedMode = normalizedRequestedMode;
  if (resolvedMode === "auto") {
    resolvedMode =
      normalizedSubjectType === "public-figure" || normalizedSubjectType === "fictional"
        ? "model-first"
        : "search-first";
  }

  return {
    requestedMode: normalizedRequestedMode,
    resolvedMode,
    subjectType: normalizedSubjectType,
    searchEnabled: resolvedMode === "search-first" || resolvedMode === "hybrid",
    summary: describeStrategy(resolvedMode, normalizedSubjectType)
  };
}

export function buildNextActionsForStrategy(strategy) {
  const baseActions = [];

  if (strategy.resolvedMode === "model-first") {
    baseActions.push(
      "Use stable world knowledge to fill the five markdown assets before treating the persona as research-backed canon."
    );
    baseActions.push(
      "If you want traceability later, rerun extract with --strategy hybrid --resume to collect search evidence without overwriting existing files."
    );
  } else if (strategy.resolvedMode === "hybrid") {
    baseActions.push("Review the search-backed draft and keep only signals that match the intended persona skeleton.");
    baseActions.push("If you already wrote a model-first draft, prefer rerunning hybrid with --resume for verification.");
  } else {
    baseActions.push("Review the five markdown assets and replace noisy snippets with tighter persona synthesis.");
  }

  baseActions.push("Run validate to check whether the hard skeleton is stable enough.");
  baseActions.push("Run compile once the persona is marked compilable.");

  return baseActions;
}

function describeStrategy(resolvedMode, subjectType) {
  switch (resolvedMode) {
    case "model-first":
      return subjectType === "public-figure"
        ? "Public-figure route: start from stable model/world knowledge, then verify only if needed."
        : "Model-first route: start from stable model/world knowledge without external search.";
    case "hybrid":
      return "Hybrid route: preserve model-led drafting, then collect search evidence for verification and cleanup.";
    case "search-first":
      return "Search-first route: collect external evidence first, then synthesize the persona draft.";
    default:
      return "Auto route: resolve the extraction path from the subject type.";
  }
}

function normalizeValue(value, allowedValues, fallback) {
  const normalized = String(value ?? fallback)
    .trim()
    .toLowerCase();

  return allowedValues.has(normalized) ? normalized : fallback;
}
