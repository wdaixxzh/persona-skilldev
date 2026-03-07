const VALID_STRATEGIES = new Set(["auto", "model-first", "search-first", "hybrid"]);
const VALID_SUBJECT_TYPES = new Set(["auto", "public-figure", "private-person", "fictional"]);
const VALID_SYNTHESIS_MODES = new Set(["auto", "template", "heuristic", "llm"]);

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

export function resolveSynthesisStrategy({
  extractionStrategy,
  requestedMode = "auto",
  llmAvailable = false
}) {
  const normalizedRequestedMode = normalizeValue(requestedMode, VALID_SYNTHESIS_MODES, "auto");
  let resolvedMode = normalizedRequestedMode;

  if (resolvedMode === "auto") {
    switch (extractionStrategy.resolvedMode) {
      case "model-first":
        resolvedMode = llmAvailable ? "llm" : "template";
        break;
      case "hybrid":
        resolvedMode = llmAvailable ? "llm" : "heuristic";
        break;
      default:
        resolvedMode = "heuristic";
        break;
    }
  }

  if (resolvedMode === "llm" && !llmAvailable) {
    throw new Error(
      "LLM synthesis was requested, but no compatible LLM configuration is available."
    );
  }

  return {
    requestedMode: normalizedRequestedMode,
    resolvedMode,
    llmAvailable,
    summary: describeSynthesisMode(resolvedMode)
  };
}

export function buildNextActionsForStrategy(strategy, synthesisStrategy = null) {
  const baseActions = [];
  const synthesisMode = synthesisStrategy?.resolvedMode ?? "template";

  if (strategy.resolvedMode === "model-first") {
    if (synthesisMode === "llm") {
      baseActions.push(
        "Review the LLM-generated draft and keep only claims that feel stable enough to become long-lived persona canon."
      );
    } else {
      baseActions.push(
        "Use stable world knowledge to fill the five markdown assets before treating the persona as research-backed canon."
      );
    }
    baseActions.push(
      "If you want traceability later, rerun extract with --strategy hybrid --resume to collect search evidence without overwriting existing files."
    );
  } else if (strategy.resolvedMode === "hybrid" || strategy.resolvedMode === "search-first") {
    baseActions.push(
      synthesisMode === "llm"
        ? "Review the LLM-synthesized draft against the collected sources and remove any overreach."
        : "Review the search-backed draft and keep only signals that match the intended persona skeleton."
    );

    if (strategy.resolvedMode === "hybrid") {
      baseActions.push(
        "If you already wrote a model-first draft, prefer rerunning hybrid with --resume for verification."
      );
    }
  } else {
    baseActions.push("Review the five markdown assets and replace noisy snippets with tighter persona synthesis.");
  }

  if (synthesisMode !== "llm" && strategy.resolvedMode !== "model-first") {
    baseActions.push("Consider rerunning extract with --synthesis llm once an LLM provider is configured.");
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

function describeSynthesisMode(resolvedMode) {
  switch (resolvedMode) {
    case "llm":
      return "Use an OpenAI-compatible LLM to synthesize dense persona assets.";
    case "heuristic":
      return "Use the built-in heuristic synthesis layer.";
    case "template":
      return "Scaffold mode only. The persona assets remain guided templates.";
    default:
      return "Resolve synthesis mode automatically from the extraction strategy and available providers.";
  }
}

function normalizeValue(value, allowedValues, fallback) {
  const normalized = String(value ?? fallback)
    .trim()
    .toLowerCase();

  return allowedValues.has(normalized) ? normalized : fallback;
}
