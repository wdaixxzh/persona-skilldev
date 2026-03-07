const DEFAULT_ENDPOINT = "https://api.tavily.com/search";

export const tavilyProvider = {
  name: "tavily",
  async search(query, options = {}) {
    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) {
      throw new Error("TAVILY_API_KEY is not set.");
    }

    const response = await fetch(DEFAULT_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: options.maxResults ?? 5,
        search_depth: options.searchDepth ?? "advanced",
        include_raw_content: true
      })
    });

    if (!response.ok) {
      const responseText = await response.text();
      throw new Error(`Tavily search failed (${response.status}): ${responseText}`);
    }

    const payload = await response.json();
    return (payload.results ?? []).map((result) => ({
      title: result.title ?? "Untitled",
      url: result.url,
      publishedAt: result.published_date ?? null,
      summary: result.content ?? "",
      snippet: result.content ?? "",
      rawContent: result.raw_content ?? "",
      raw: result,
      confidence: typeof result.score === "number" ? result.score : null,
      tags: []
    }));
  }
};
