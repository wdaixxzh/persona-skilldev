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

  lines.push(
    ""
  );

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
        return `${quotedName} 生平 成长 早年 转折 经历 传记 回忆`;
      case "library":
        return `${quotedName} 思想 影响 读书 导师 学术观点 方法 对称 理论`;
      case "sensory_bias":
        return `${quotedName} 性格 喜好 厌恶 习惯 回忆 细节 日常`;
      case "logic_patterns":
        return `${quotedName} 演讲 讲课 风格 表达 论证 访谈 语录 方法`;
      case "values_and_tradeoffs":
        return `${quotedName} 价值观 原则 取舍 信念 选择 访谈 独立思考 真理 学术态度 品味 研究方向`;
      default:
        return `${quotedName} ${assetKey}`;
    }
  }

  switch (assetKey) {
    case "biography":
      return `${quotedName} formative experiences turning points upbringing letters biography`;
    case "library":
      return `${quotedName} books influences philosophy mentors letters intellectual influences`;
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
  return [...new Set([buildAssetQuery(personaName, assetKey), ...aliases.map((alias) => buildAssetQuery(alias, assetKey))])];
}
