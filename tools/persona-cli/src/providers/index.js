import { tavilyProvider } from "./tavily.js";

export function getProvider(name) {
  if (!name || name === "tavily") {
    return tavilyProvider;
  }

  throw new Error(`Unsupported provider: ${name}`);
}
