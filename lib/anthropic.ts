import "server-only";

export class AnthropicError extends Error {
  constructor() {
    super("Seed generation is unavailable.");
    this.name = "AnthropicError";
  }
}

export async function generateText(system: string, input: string, maxTokens = 4000, event: "seed_generation" | "milestone_generation" | "task_extraction" = "seed_generation"): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim();
  if (!key || !model) throw new AnthropicError();

  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let status = 0;
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "anthropic-version": "2023-06-01",
          "x-api-key": key,
        },
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
        body: JSON.stringify({
          model, system, max_tokens: maxTokens,
          messages: [{ role: "user", content: input }],
        }),
      });
      status = response.status;
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new AnthropicError();
      }
      const payload = await response.json();
      if (Number.isSafeInteger(payload?.usage?.input_tokens)) inputTokens = payload.usage.input_tokens;
      if (Number.isSafeInteger(payload?.usage?.output_tokens)) outputTokens = payload.usage.output_tokens;
      if (event === "milestone_generation" && payload?.stop_reason === "max_tokens") {
        console.warn("Milestone generation reached the output token limit");
      }
      if (payload?.stop_reason !== "end_turn" || !Array.isArray(payload.content)) {
        throw new AnthropicError();
      }
      const text = payload.content
        .map((block: { type?: string; text?: string }) =>
          block?.type === "text" && typeof block.text === "string" ? block.text : "")
        .filter(Boolean).join("\n").trim();
      if (!text) throw new AnthropicError();
      return text;
    } catch (error) {
      const transient = status >= 500 && status < 600 ||
        (status === 0 && error instanceof TypeError);
      if (attempt === 2 || !transient || controller.signal.aborted || Date.now() - started >= 5000) {
        throw new AnthropicError();
      }
    } finally {
      clearTimeout(timer);
      console.info(JSON.stringify({
        event, attempt, status, inputTokens, outputTokens,
        latencyMs: Date.now() - started, timeout: controller.signal.aborted,
      }));
    }
  }
  throw new AnthropicError();
}
