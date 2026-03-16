export const ASSET_DEFINITIONS = [
  {
    key: "biography",
    fileName: "biography.md",
    role: "hybrid",
    title: "Biography",
    purpose:
      "Document the persona formation story. Focus on formative experience, interpretation, and what became stable afterward.",
    sections: [
      "Formation Arc",
      "Turning Points",
      "Recurring Wounds And Sources Of Pride",
      "Enduring Interpretation Of Experience"
    ]
  },
  {
    key: "library",
    fileName: "library.md",
    role: "skeleton",
    title: "Library",
    purpose:
      "Capture the models, books, mentors, frameworks, and durable intellectual anchors this persona returns to.",
    sections: [
      "Core Influences",
      "Mental Models",
      "Recurring References",
      "Ideas Rejected Or Distrusted"
    ]
  },
  {
    key: "sensory_bias",
    fileName: "sensory_bias.md",
    role: "soft_tissue",
    title: "Sensory Bias",
    purpose:
      "Capture what the persona notices first, what calms them, what disgusts them, and what carries emotional weight.",
    sections: [
      "Attention Bias",
      "Comfort And Sanctuary",
      "Disgust And Aversion",
      "Emotional Texture"
    ]
  },
  {
    key: "logic_patterns",
    fileName: "logic_patterns.md",
    role: "hybrid",
    title: "Logic Patterns",
    purpose:
      "Capture speaking cadence, persuasion style, decision rhythm, and how this persona moves toward conclusions.",
    sections: [
      "Speaking Rhythm",
      "Decision Algorithm",
      "Persuasion Style",
      "Language Fingerprints"
    ]
  },
  {
    key: "values_and_tradeoffs",
    fileName: "values_and_tradeoffs.md",
    role: "skeleton",
    title: "Values And Tradeoffs",
    purpose:
      "Define the stable hierarchy of values, acceptable costs, conflict resolution rules, and defaults under uncertainty.",
    sections: [
      "Priority Hierarchy",
      "Conflict Rules",
      "Acceptable Costs",
      "Defaults Under Uncertainty"
    ]
  }
];

export const MODE_CONFIGS = {
  advisory: {
    summary: "Advice and problem solving",
    priorities: ["library", "values_and_tradeoffs", "biography"]
  },
  creative: {
    summary: "Creation and generative writing",
    priorities: ["sensory_bias", "logic_patterns", "biography"]
  },
  critic: {
    summary: "Review, critique, and debate",
    priorities: ["values_and_tradeoffs", "logic_patterns", "sensory_bias"]
  }
};

const MODEL_FIRST_ASSET_HINTS = {
  biography:
    "Use only stable public knowledge. Capture the 2-4 formative experiences most likely to shape the persona, and leave uncertain anecdotes out.",
  library:
    "List only durable influences, teachers, institutions, or ideas that are broadly associated with this persona.",
  sensory_bias:
    "Only include sensory or emotional patterns that are publicly repeated enough to be trustworthy. Avoid invented micro-details.",
  logic_patterns:
    "Summarize high-confidence speaking and reasoning patterns. Do not force a mannerism if you are not sure it is stable.",
  values_and_tradeoffs:
    "Capture only value priorities that are repeatedly visible in public knowledge. Avoid turning one-off quotes into universal laws."
};

export function renderAssetTemplate(asset, personaName, researchLeads = [], options = {}) {
  const extractionMode = options.extractionMode ?? "search-first";
  const lines = [
    `# ${asset.title}: ${personaName}`,
    "",
    `> Purpose: ${asset.purpose}`
  ];

  if (extractionMode === "model-first") {
    lines.push(
      "> Draft status: Model-first scaffold. No external research has been collected yet. Use stable world knowledge first, then optionally rerun extract with --strategy hybrid or --strategy search-first for verification."
    );
  }

  lines.push("");

  for (const section of asset.sections) {
    lines.push(`## ${section}`);
    if (extractionMode === "model-first") {
      lines.push(`<!-- ${MODEL_FIRST_ASSET_HINTS[asset.key]} -->`);
    } else {
      lines.push("<!-- Replace this placeholder with synthesized persona material. -->");
    }
    lines.push("");
  }

  if (researchLeads.length > 0) {
    lines.push("## Seed Signals");
    lines.push("");
    for (const lead of researchLeads) {
      lines.push(`- ${lead.title}`);
      lines.push(`  - URL: ${lead.url}`);
      if (lead.summary) {
        lines.push(`  - Summary: ${lead.summary}`);
      } else if (lead.snippet) {
        lines.push(`  - Snippet: ${lead.snippet}`);
      }
      lines.push("");
    }
  }

  return `${lines.join("\n").trim()}\n`;
}

export function buildAssetQuery(personaName, assetKey) {
  const quotedName = personaName.includes('"') ? personaName : `"${personaName}"`;
  const isCjkName = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
    personaName
  );

  if (isCjkName) {
    switch (assetKey) {
      case "biography":
        return `${quotedName} \u751f\u5e73 \u6210\u957f \u65e9\u5e74 \u8f6c\u6298 \u7ecf\u5386 \u4f20\u8bb0 \u56de\u5fc6`;
      case "library":
        return `${quotedName} \u601d\u60f3 \u5f71\u54cd \u5bfc\u5e08 \u4e66\u4fe1 \u8bbf\u8c08 \u6f14\u8bb2 \u6587\u96c6 \u7814\u7a76\u65b9\u6cd5 \u7406\u8bba \u5b66\u672f\u54c1\u5473`;
      case "sensory_bias":
        return `${quotedName} \u6027\u683c \u504f\u597d \u538c\u6076 \u4e60\u60ef \u56de\u5fc6 \u7ec6\u8282 \u65e5\u5e38`;
      case "logic_patterns":
        return `${quotedName} \u6f14\u8bb2 \u8868\u8fbe \u98ce\u683c \u8bba\u8bc1 \u8bbf\u8c08 \u8bed\u5f55 \u65b9\u6cd5`;
      case "values_and_tradeoffs":
        return `${quotedName} \u4ef7\u503c\u89c2 \u539f\u5219 \u53d6\u820d \u4fe1\u5ff5 \u9009\u62e9 \u8bbf\u8c08 \u72ec\u7acb\u601d\u8003 \u771f\u7406 \u5b66\u672f\u6001\u5ea6 \u54c1\u5473 \u7814\u7a76\u65b9\u5411`;
      default:
        return `${quotedName} ${assetKey}`;
    }
  }

  switch (assetKey) {
    case "biography":
      return `${quotedName} formative experiences turning points upbringing letters biography`;
    case "library":
      return `${quotedName} mentors letters interviews lectures essays selected papers intellectual influences mental models research style`;
    case "sensory_bias":
      return `${quotedName} personality habits preferences aversions imagination quotes details`;
    case "logic_patterns":
      return `${quotedName} speaking style rhetoric letters notes metaphors decision making`;
    case "values_and_tradeoffs":
      return `${quotedName} values beliefs priorities discipline imagination principles letters`;
    default:
      return `${quotedName} ${assetKey}`;
  }
}

export function buildAssetQueries(personaName, aliases = [], assetKey) {
  const queries = new Set([buildAssetQuery(personaName, assetKey)]);
  const isCjkName = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
    personaName
  );

  if (isCjkName) {
    switch (assetKey) {
      case "biography":
        queries.add(`${personaName} 人物 回忆 访谈 传记 生平`);
        break;
      case "library":
        queries.add(`${personaName} 学术思想 研究方法 访谈 演讲 论文`);
        break;
      case "logic_patterns":
        queries.add(`${personaName} 访谈 演讲 问答 表达 风格`);
        break;
      case "values_and_tradeoffs":
        queries.add(`${personaName} 访谈 演讲 研究品味 判断 原则`);
        break;
      case "sensory_bias":
        queries.add(`${personaName} 回忆 细节 性格 偏好`);
        break;
      default:
        break;
    }
  }

  for (const alias of aliases) {
    queries.add(buildAssetQuery(alias, assetKey));
  }

  return [...queries];
}
