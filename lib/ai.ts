// Tích hợp Claude qua Anthropic API chính thức (cần ANTHROPIC_API_KEY riêng — gói Claude Max KHÔNG bao gồm API).
import Anthropic from "@anthropic-ai/sdk";
import { env } from "./env";
import { prisma } from "./db";
import { pacificDateKey } from "./time";

// Giá tham khảo USD / 1M token (cập nhật khi Anthropic đổi giá)
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-fable-5-2": { in: 8, out: 40 },
};

export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

export function aiAvailable() {
  return Boolean(env.anthropicApiKey);
}

export type AiResult = { text: string; inputTokens: number; outputTokens: number; costUsd: number | null; durationMs: number; model: string };

/**
 * Gọi Claude một lần. System prompt cố định đặt trước để tận dụng prompt caching; chỉ gửi context cần cho tác vụ.
 */
export async function runClaude(workspaceId: string, opts: { system: string; prompt: string; maxTokens?: number; effort?: "low" | "medium" | "high" }): Promise<AiResult> {
  if (!aiAvailable()) throw new Error("Chưa cấu hình ANTHROPIC_API_KEY — dùng chế độ Copy prompt / Dán kết quả");
  const client = new Anthropic({ apiKey: env.anthropicApiKey });
  const t0 = Date.now();
  const stream = client.beta.messages.stream({
    model: AI_MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "medium" },
    system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: opts.prompt }],
  });
  let msg;
  try {
    msg = await stream.finalMessage();
  } catch (e) {
    await trackAi(workspaceId, true);
    if (e instanceof Anthropic.AuthenticationError) throw new Error("ANTHROPIC_API_KEY không hợp lệ");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Anthropic API đang giới hạn tốc độ — thử lại sau");
    if (e instanceof Anthropic.APIError) throw new Error(`Anthropic API ${e.status}: ${e.message}`);
    throw e;
  }
  await trackAi(workspaceId, false);
  if (msg.stop_reason === "refusal") throw new Error("Mô hình từ chối yêu cầu này (refusal)");
  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  const u = msg.usage;
  const inTok = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  const p = PRICING[msg.model] ?? PRICING[AI_MODEL];
  const cost = p ? ((u.input_tokens ?? 0) * p.in + (u.cache_creation_input_tokens ?? 0) * p.in * 1.25 + (u.cache_read_input_tokens ?? 0) * p.in * 0.1 + u.output_tokens * p.out) / 1e6 : null;
  return { text, inputTokens: inTok, outputTokens: u.output_tokens, costUsd: cost, durationMs: Date.now() - t0, model: msg.model };
}

async function trackAi(workspaceId: string, error: boolean) {
  const date = pacificDateKey();
  await prisma.apiQuota.upsert({
    where: { workspaceId_date_api: { workspaceId, date, api: "ANTHROPIC" } },
    create: { workspaceId, date, api: "ANTHROPIC", units: 1, calls: 1, errors: error ? 1 : 0 },
    update: { units: { increment: 1 }, calls: { increment: 1 }, errors: { increment: error ? 1 : 0 } },
  });
}
