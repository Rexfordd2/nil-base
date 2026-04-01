/**
 * Minimal OpenAI-compatible chat completion client.
 * Reads OPENAI_API_KEY at call time — never at module load.
 * Worker-only: the web process will never have this key set.
 * Returns a typed failure result when the key is absent or the call fails.
 */

export interface LlmCallResult {
  success: boolean;
  raw: string | null;
  failureReason?: string;
  latencyMs: number;
  modelId: string;
}

export interface LlmCallOptions {
  maxTokens?: number;
  temperature?: number;
  model?: string;
}

const DEFAULT_MODEL = "gpt-4o-mini";

export async function callChatCompletion(
  systemPrompt: string,
  userMessage: string,
  options?: LlmCallOptions,
): Promise<LlmCallResult> {
  const start = Date.now();
  const apiKey = process.env.OPENAI_API_KEY;
  const modelId = options?.model ?? DEFAULT_MODEL;

  if (!apiKey) {
    return {
      success: false,
      raw: null,
      failureReason: "OPENAI_API_KEY not configured — AI extraction is worker-only",
      latencyMs: Date.now() - start,
      modelId,
    };
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
        max_tokens: options?.maxTokens ?? 2048,
        temperature: options?.temperature ?? 0.1,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      return {
        success: false,
        raw: null,
        failureReason: `OpenAI API error ${response.status}: ${errorText}`,
        latencyMs: Date.now() - start,
        modelId,
      };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? null;

    if (!raw) {
      return {
        success: false,
        raw: null,
        failureReason: "Model returned empty content",
        latencyMs: Date.now() - start,
        modelId,
      };
    }

    return { success: true, raw, latencyMs: Date.now() - start, modelId };
  } catch (err) {
    return {
      success: false,
      raw: null,
      failureReason: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - start,
      modelId,
    };
  }
}
