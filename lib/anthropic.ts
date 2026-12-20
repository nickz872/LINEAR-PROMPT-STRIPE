import "server-only";

export class AnthropicError extends Error {
  constructor() {
    super("Seed generation is unavailable.");
    this.name = "AnthropicError";
  }
}

function guidance(outputLimit: number, target: string) {
  return `We value your creativity and independent engineering judgment. Optimize resource use while protecting quality.
Aim for approximately ${target} output tokens. Use fewer for simple work and up to ${outputLimit} when complexity, correctness, security or clarity requires it. This is a guideline, not a quota.
Choose creative solutions within the requested scope. Avoid repetition. Preserve every required detail, the exact output format and the milestone boundaries.`;
}

export async function generateText(system: string, input: string, maxTokens?: number, event: "seed_generation" | "milestone_generation" | "next_milestone_generation" | "task_extraction" = "seed_generation"): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim();
  if (!key || !model) throw new AnthropicError();

  const nextMilestone = event === "next_milestone_generation";
  const outputLimit = nextMilestone ? 8000 : 5000;
  const requestBudgetMs = nextMilestone ? 90_000 : 50_000;
  const instructions = event === "task_extraction" ? system : `${guidance(outputLimit, nextMilestone ? "4,000" : "2,000")}\n\n${system}`;
  // Share one budget across retries to leave time for auth and database writes.
  const deadline = Date.now() + requestBudgetMs;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    const remaining = deadline - started;
    if (remaining <= 0) throw new AnthropicError();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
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
          model, system: instructions, max_tokens: Math.min(maxTokens ?? outputLimit, outputLimit),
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
      if ((nextMilestone || event === "milestone_generation") && payload?.stop_reason === "max_tokens") {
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
