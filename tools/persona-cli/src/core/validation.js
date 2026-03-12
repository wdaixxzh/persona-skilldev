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

const SEMANTIC_ANCHORS = {
  biography:
    /born|childhood|family|mother|father|early|moved|mentor|war|formation|interpreted|生平|成长|早年|家庭|母亲|父亲|求学|战乱|转折/gi,
  library:
    /mentor|book|books|influence|theory|model|framework|symmetry|read|reading|思想|导师|著作|理论|模型|方法|影响|学术/gi,
  sensory_bias:
    /habit|liked|loved|hated|noticed|comfort|calm|disgust|attention|texture|习惯|偏好|厌恶|回忆|细节|性格|注意/gi,
  logic_patterns:
    /method|habit|explained|argued|asked|question|plan|style|speech|lecture|read|writing|方法|习惯|解释|论证|表达|风格|讲座|演讲|访谈/gi,
  values_and_tradeoffs:
    /principle|truth|belief|discipline|integrity|independent thinking|should|must|prefer|rather than|judgment|taste|direction|courage|原则|真理|信念|纪律|独立思考|判断|取舍|选择|坚持|不应|应该|方向|品味/gi
};

const NOISE_PATTERNS =
  /wikiquote has quotations related|wikimedia commons has media related|external links|touching china annual person|相关阅读|相关文章|责任编辑/i;

const PROVISIONAL_PATTERNS = [
  /No clear source-backed signal surfaced yet\./g,
  /current research does not yet provide a reliable first-pass claim/gi
];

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
    const hasDraftMarker = /^> Draft status:/im.test(content);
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
    const unsupportedSectionCount = PROVISIONAL_PATTERNS.reduce(
      (total, pattern) => total + ((content.match(pattern) || []).length),
      0
    );
    const signalLength = contentWithoutComments.length;
    const threshold = THRESHOLDS[asset.key] ?? 250;
    let completeness = Math.min(1, signalLength / threshold);
    const anchorCount = countMatches(contentWithoutComments, SEMANTIC_ANCHORS[asset.key]);

    if (todoCount > 0) {
      completeness = Math.max(0, completeness - Math.min(0.35, todoCount * 0.05));
    }

    if (anchorCount === 0) {
      completeness = Math.min(completeness, 0.4);
    } else if (anchorCount === 1) {
      completeness = Math.min(completeness, 0.6);
    }

    if (NOISE_PATTERNS.test(contentWithoutComments)) {
      completeness = Math.min(completeness, 0.4);
    }

    if (unsupportedSectionCount > 0) {
      completeness = Math.max(0, completeness - unsupportedSectionCount * 0.12);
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
        promotionStatus: manifest.assets[assetKey].promotionStatus ?? "not_promoted",
        promotedAt: manifest.assets[assetKey].promotedAt ?? null,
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
    manifest.status =
      manifest.promotion?.status === "promoted" ? "promoted" : compilable ? "compilable" : "draft";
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

function countMatches(content, pattern) {
  if (!pattern) {
    return 0;
  }

  const matches = String(content).match(pattern);
  return matches ? matches.length : 0;
}
