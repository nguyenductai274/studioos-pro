import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { runClaude } from "@/lib/ai";
import { SYSTEM_PROMPT } from "@/lib/presets";
import { rateLimit } from "@/lib/ratelimit";

export const maxDuration = 300;

export const POST = handler(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireApi("content.edit");
  if (!rateLimit("ai:" + ctx.user.id, 20, 60_000)) throw new HttpError(429, "Quá nhiều yêu cầu AI");
  const { id } = await params;
  const t = await prisma.aiTask.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!t) throw new HttpError(404, "Không tìm thấy");
  await prisma.aiTask.update({ where: { id }, data: { status: "RUNNING" } });
  try {
    const r = await runClaude(ctx.workspace.id, { system: SYSTEM_PROMPT, prompt: t.input ? `${t.prompt}\n\n## Input\n${t.input}` : t.prompt });
    const history = [...((t.history as unknown[]) ?? []), { at: new Date().toISOString(), by: ctx.user.name, action: "run_api", model: r.model }];
    await prisma.aiTask.update({ where: { id }, data: { status: "DONE", output: r.text, durationMs: r.durationMs, cost: r.costUsd, inputTokens: r.inputTokens, outputTokens: r.outputTokens, error: null, history: history as object[] } });
    return NextResponse.json({ message: `Hoàn thành (${r.inputTokens}+${r.outputTokens} tokens, ~$${r.costUsd?.toFixed(4) ?? "?"})` });
  } catch (e) {
    await prisma.aiTask.update({ where: { id }, data: { status: "FAILED", error: (e as Error).message } });
    throw e;
  }
});
