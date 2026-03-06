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

export function renderAssetTemplate(asset, personaName, researchLeads = []) {
  const lines = [
    `# ${asset.title}: ${personaName}`,
    "",
    `> Purpose: ${asset.purpose}`,
    ""
  ];

  for (const section of asset.sections) {
    lines.push(`## ${section}`);
    lines.push("<!-- Replace this placeholder with synthesized persona material. -->");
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
  switch (assetKey) {
    case "biography":
      return `${personaName} formative experiences turning points failure lessons biography`;
    case "library":
      return `${personaName} books influences philosophy mental models mentors`;
    case "sensory_bias":
      return `${personaName} habits likes dislikes disgust comfort quotes details`;
    case "logic_patterns":
      return `${personaName} speaking style rhetoric decision making quotes interviews`;
    case "values_and_tradeoffs":
      return `${personaName} values principles tradeoffs priorities beliefs interviews`;
    default:
      return `${personaName} ${assetKey}`;
  }
}
