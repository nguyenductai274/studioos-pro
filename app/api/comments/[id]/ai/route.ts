import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { aiAvailable, runClaude } from "@/lib/ai";
import { loadComment } from "@/lib/comment-access";
import { rateLimit } from "@/lib/ratelimit";

const SYSTEM = `Bạn là trợ lý cộng đồng cho kênh YouTube. Quy tắc: trả lời ngắn gọn, lịch sự, đúng ngôn ngữ của người bình luận; không hứa hẹn, không xin like/sub, không chèn link, không tạo tương tác giả, không tranh cãi; nếu bình luận chứa thông tin sai thì đính chính nhẹ nhàng; nếu là spam/xúc phạm thì trả lời đúng một dòng "SKIP". Chỉ xuất nội dung phản hồi, không giải thích.`;

// AI chỉ tạo NHÁP hoặc bản dịch. Việc gửi luôn cần người duyệt.
export const POST = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await requireApi("comments.reply");
  if (!rateLimit(`cai:${ctx.user.id}`, 60, 60 * 60_000)) throw new HttpError(429, "Quá nhiều yêu cầu AI, thử lại sau");
  const c = await loadComment(ctx, id);
  if (!aiAvailable()) throw new HttpError(400, "Chưa cấu hình ANTHROPIC_API_KEY — viết nháp thủ công hoặc dùng mẫu phản hồi");
  const { mode, template } = z.object({ mode: z.enum(["draft", "translate"]), template: z.string().max(4000).optional() }).parse(await req.json());
  const prompt = mode === "translate"
    ? `Dịch bình luận sau sang tiếng Việt, giữ nguyên ý và sắc thái. Chỉ xuất bản dịch.\n\n${c.text}`
    : `Kênh: ${c.channel.name} (ngôn ngữ kênh: ${c.channel.language ?? "không rõ"})\nVideo: ${c.videoTitle ?? "không rõ"}\nBình luận của ${c.author ?? "người xem"}:\n"""${c.text}"""\n${template ? `\nMẫu phản hồi tham khảo (điều chỉnh cho phù hợp):\n${template}\n` : ""}\nViết 1 phản hồi đề xuất.`;
  const task = await prisma.aiTask.create({ data: { workspaceId: ctx.workspace.id, title: `${mode === "translate" ? "Dịch" : "Nháp phản hồi"} bình luận #${c.channel.code}`, toolName: "Claude API", prompt, status: "RUNNING" } });
  try {
    const r = await runClaude(ctx.workspace.id, { system: SYSTEM, prompt, maxTokens: 2000, effort: "low" });
    await prisma.aiTask.update({ where: { id: task.id }, data: { status: "DONE", output: r.text, durationMs: r.durationMs, cost: r.costUsd, inputTokens: r.inputTokens, outputTokens: r.outputTokens } });
    if (mode === "translate") await prisma.comment.update({ where: { id }, data: { translation: r.text } });
    else await prisma.comment.update({ where: { id }, data: { replyDraft: r.text.trim() === "SKIP" ? null : r.text, replyStatus: r.text.trim() === "SKIP" ? "NONE" : "DRAFT", approvedBy: null } });
    return NextResponse.json({ message: mode === "translate" ? "Đã dịch" : r.text.trim() === "SKIP" ? "AI đề nghị bỏ qua (spam/xúc phạm)" : "Đã tạo nháp — cần duyệt trước khi gửi" });
  } catch (e) {
    await prisma.aiTask.update({ where: { id: task.id }, data: { status: "FAILED", error: (e as Error).message } });
    throw new HttpError(502, (e as Error).message);
  }
});
