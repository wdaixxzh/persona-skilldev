const DEFAULT_BASE_URL = "https://api.openai.com/v1";

export function createOpenAiCompatibleProvider(config = {}) {
  return {
    name: "openai-compatible",
    async complete({ messages, model, temperature = 0.2, maxTokens = 2200 }) {
      const apiKey = config.apiKey ?? process.env.PERSONA_LLM_API_KEY ?? process.env.OPENAI_API_KEY;
      const baseUrl =
        stripTrailingSlash(
          config.baseUrl ?? process.env.PERSONA_LLM_BASE_URL ?? process.env.OPENAI_BASE_URL
        ) ?? DEFAULT_BASE_URL;
      const resolvedModel =
        model ?? config.model ?? process.env.PERSONA_LLM_MODEL ?? process.env.OPENAI_MODEL;

      if (!apiKey) {
        throw new Error("PERSONA_LLM_API_KEY or OPENAI_API_KEY is not set.");
      }
      if (!resolvedModel) {
        throw new Error("PERSONA_LLM_MODEL or OPENAI_MODEL is not set.");
      }

      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: resolvedModel,
          temperature,
          max_tokens: maxTokens,
          messages
        })
      });

      if (!response.ok) {
        const responseText = await response.text();
        throw new Error(
          `OpenAI-compatible completion failed (${response.status}): ${responseText}`
        );
      }

      const payload = await response.json();
      const content = payload.choices?.[0]?.message?.content;
      const text = normalizeMessageContent(content);
      if (!text) {
        throw new Error("OpenAI-compatible completion returned no message content.");
      }

      return {
        provider: this.name,
        model: resolvedModel,
        text,
        raw: payload
      };
    }
  };
}

function normalizeMessageContent(content) {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (part?.type === "text") {
          return part.text ?? "";
        }
        return "";
      })
      .join("")
      .trim();
  }

  return "";
}

function stripTrailingSlash(value) {
  if (!value) {
    return null;
  }

  return String(value).replace(/\/+$/, "");
}
