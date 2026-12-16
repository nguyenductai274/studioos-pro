import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadProject } from "@/lib/project-access";
import { buildStepPrompt, PRESETS, STEPS, SYSTEM_PROMPT, type StepKey } from "@/lib/presets";
import { runClaude } from "@/lib/ai";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";

export const maxDuration = 300;

const inputSchema = z.object({
  projectId: z.string(),
  step: z.string(),
  topic: z.string().min(1).max(2000),
  language: z.string().max(50),
  market: z.string().max(100),
  durationMin: z.coerce.number().min(0.25).max(600),
  preset: z.string(),
});

export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("content.edit");
  if (!rateLimit("ai:" + ctx.user.id, 20, 60_000)) throw new HttpError(429, "Quá nhiều yêu cầu AI, đợi 1 phút");
  const b = inputSchema.parse(await req.json());
  const project = await loadProject(ctx, b.projectId);
  const step = STEPS.find((s) => s.key === b.step);
  if (!step) throw new HttpError(400, "Bước không hợp lệ");
  const preset = PRESETS.find((p) => p.key === b.preset) ?? PRESETS[0];
  const ch = project.channelId ? await prisma.channel.findUnique({ where: { id: project.channelId } }) : null;
  const outputs = (project.outputs ?? {}) as Partial<Record<StepKey, string>>;
  const prompt = buildStepPrompt(step, { topic: b.topic, channelName: ch?.name ?? "(chưa gắn kênh)", language: b.language, market: b.market, durationMin: b.durationMin, preset, channelConfig: ch?.config as Record<string, unknown> | null, mainKeyword: project.mainKeyword }, outputs);
  const task = await prisma.aiTask.create({ data: { workspaceId: ctx.workspace.id, title: `${step.label} · ${project.title}`, toolName: "Claude API", prompt, status: "RUNNING", videoProjectId: project.id } });
  try {
    const r = await runClaude(ctx.workspace.id, { system: SYSTEM_PROMPT, prompt, effort: step.key === "script" || step.key === "research" ? "high" : "medium" });
    await prisma.aiTask.update({ where: { id: task.id }, data: { status: "DONE", output: r.text, durationMs: r.durationMs, cost: r.costUsd, inputTokens: r.inputTokens, outputTokens: r.outputTokens, history: [{ at: new Date().toISOString(), by: ctx.user.name, action: "run", model: r.model }] } });
    const data: Record<string, unknown> = { outputs: { ...outputs, [step.key]: r.text } };
    if (step.projectField && !(project as Record<string, unknown>)[step.projectField]) data[step.projectField] = r.text;
    await prisma.videoProject.update({ where: { id: project.id }, data });
    await audit(ctx, "ai.production_run", "VideoProject", project.id, { step: step.key, tokens: r.inputTokens + r.outputTokens });
    return NextResponse.json({ text: r.text, costUsd: r.costUsd, tokens: { in: r.inputTokens, out: r.outputTokens }, model: r.model, message: `Đã tạo ${step.label}` });
  } catch (e) {
    await prisma.aiTask.update({ where: { id: task.id }, data: { status: "FAILED", error: (e as Error).message } });
    throw e;
  }
});
