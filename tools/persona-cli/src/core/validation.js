import path from "node:path";
import { ASSET_DEFINITIONS } from "./assets.js";
import { fileExists, normalizeWhitespace, readText, toIsoString } from "./utils.js";

const THRESHOLDS = {
  biography: 350,
  library: 300,
  sensory_bias: 220,
  logic_patterns: 220,
  values_and_tradeoffs: 300
};

export async function validatePersona(personaDir, manifest) {
  const warnings = [];
  const details = [];
  const assetStates = {};

  for (const asset of ASSET_DEFINITIONS) {
    const assetPath = path.join(personaDir, asset.fileName);
    const exists = await fileExists(assetPath);

    if (!exists) {
      assetStates[asset.key] = {
        status: "missing",
        completeness: 0,
        confidence: 0
      };
      warnings.push(`Missing asset: ${asset.fileName}`);
      continue;
    }

    const content = normalizeWhitespace(await readText(assetPath));
    const withoutAuxiliarySections = content
      .split(/^## Seed Signals$/m)[0]
      .split(/^## Source Map$/m)[0]
      .replace(/\n### Evidence[\s\S]*?(?=\n## |\s*$)/g, "\n");
    const hasDraftMarker = /> Draft status: Auto-synthesized/i.test(content);
    const contentWithoutComments = withoutAuxiliarySections
      .replace(/<!--[\s\S]*?-->/g, "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .filter((line) => !line.startsWith("#"))
      .filter((line) => !line.startsWith(">"))
      .join("\n")
      .trim();
    const todoCount = (content.match(/TODO|placeholder/gi) || []).length;
    const signalLength = contentWithoutComments.length;
    const threshold = THRESHOLDS[asset.key] ?? 250;
    let completeness = Math.min(1, signalLength / threshold);

    if (todoCount > 0) {
      completeness = Math.max(0, completeness - Math.min(0.35, todoCount * 0.05));
    }

    let status = "draft";
    if (signalLength < 80) {
      status = "stub";
    } else if (completeness >= 0.85 && todoCount === 0 && !hasDraftMarker) {
      status = "validated";
    } else if (hasDraftMarker && completeness >= 0.55 && todoCount === 0) {
      status = "draft";
    } else if (completeness < 0.35) {
      status = "needs_research";
    } else if (todoCount > 0) {
      status = "needs_human_review";
    }

    const confidence = Number(Math.max(0.2, Math.min(1, completeness)).toFixed(2));

    assetStates[asset.key] = {
      status,
      completeness: Number(completeness.toFixed(2)),
      confidence
    };
    details.push(
      `${asset.fileName}: ${status} (completeness ${assetStates[asset.key].completeness}, confidence ${confidence})`
    );
  }

  const skeletonStable =
    (assetStates.library?.completeness ?? 0) >= 0.75 &&
    (assetStates.values_and_tradeoffs?.completeness ?? 0) >= 0.75;
  const softTissueReady =
    (assetStates.sensory_bias?.completeness ?? 0) >= 0.55 &&
    (assetStates.logic_patterns?.completeness ?? 0) >= 0.55;
  const compilable =
    skeletonStable &&
    (assetStates.biography?.completeness ?? 0) >= 0.55 &&
    (assetStates.logic_patterns?.completeness ?? 0) >= 0.55 &&
    !Object.values(assetStates).some((state) =>
      ["missing", "stub", "needs_research"].includes(state.status)
    );
  const needsHumanReview = Object.values(assetStates).some(
    (state) =>
      state.status === "needs_human_review" ||
      state.status === "draft" ||
      state.status === "missing" ||
      state.status === "stub"
  );

  const readiness = {
    advisory: classifyReadiness({
      required: [assetStates.library, assetStates.values_and_tradeoffs, assetStates.biography]
    }),
    creative: classifyReadiness({
      required: [assetStates.sensory_bias, assetStates.logic_patterns, assetStates.biography]
    }),
    critic: classifyReadiness({
      required: [
        assetStates.values_and_tradeoffs,
        assetStates.logic_patterns,
        assetStates.sensory_bias
      ]
    })
  };

  const summary = compilable
    ? needsHumanReview
      ? "Persona is compilable from an auto-synthesized draft, but human refinement is still recommended."
      : "Persona is compilable. Hard skeleton is stable enough for prompt generation."
    : skeletonStable
      ? "Research and structure exist, but human synthesis is still required before reliable compilation."
      : "Persona scaffold exists, but the hard skeleton is not stable yet.";

  if (manifest) {
    for (const [assetKey, state] of Object.entries(assetStates)) {
      if (!manifest.assets?.[assetKey]) {
        continue;
      }

      manifest.assets[assetKey] = {
        ...manifest.assets[assetKey],
        ...state,
        lastValidatedAt: toIsoString(),
        updatedAt: manifest.assets[assetKey].updatedAt ?? toIsoString()
      };
    }

    manifest.maturity = {
      skeletonStable,
      softTissueReady,
      compilable,
      needsHumanReview,
      summary
    };
    manifest.compilerReadiness = readiness;
    manifest.status = compilable ? "compilable" : "draft";
  }

  return {
    ok: warnings.length === 0 || compilable,
    skeletonStable,
    softTissueReady,
    compilable,
    needsHumanReview,
    warnings,
    details,
    compilerReadiness: readiness,
    summary
  };
}

function classifyReadiness({ required }) {
  const completeness =
    required.map((state) => state?.completeness ?? 0).reduce((total, value) => total + value, 0) /
    required.length;

  if (completeness >= 0.8) {
    return "high";
  }
  if (completeness >= 0.6) {
    return "medium";
  }
  if (completeness >= 0.35) {
    return "low";
  }
  return "blocked";
}
