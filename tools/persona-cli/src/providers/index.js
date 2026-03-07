import { createOpenAiCompatibleProvider } from "./openai-compatible.js";
import { tavilyProvider } from "./tavily.js";

export function getProvider(name) {
  if (!name || name === "tavily") {
    return tavilyProvider;
  }

  throw new Error(`Unsupported provider: ${name}`);
}

export function getLlmProvider(name, config = {}) {
  if (!name || name === "openai-compatible") {
    return createOpenAiCompatibleProvider(config);
  }

  throw new Error(`Unsupported LLM provider: ${name}`);
}
