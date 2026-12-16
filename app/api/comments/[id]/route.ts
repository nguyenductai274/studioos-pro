import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { loadComment } from "@/lib/comment-access";

// Sửa nháp / duyệt / bỏ duyệt / đánh dấu đã xử lý. Không gửi gì lên YouTube ở đây.
export const PATCH = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await requireApi("comments.reply");
  const c = await loadComment(ctx, id);
  const b = z.object({ action: z.enum(["draft", "approve", "unapprove", "dismiss"]), replyDraft: z.string().trim().max(9000).optional(), sentiment: z.enum(["POSITIVE", "NEGATIVE", "QUESTION", "NEUTRAL"]).optional() }).parse(await req.json());
  if (c.replyStatus === "SENT" && b.action !== "dismiss") throw new HttpError(409, "Bình luận đã được trả lời");
  const data: Record<string, unknown> = {};
  if (b.sentiment) data.sentiment = b.sentiment;
  if (b.action === "draft") { data.replyDraft = b.replyDraft ?? ""; data.replyStatus = b.replyDraft ? "DRAFT" : "NONE"; data.approvedBy = null; }
  if (b.action === "approve") {
    const draft = b.replyDraft ?? c.replyDraft;
    if (!draft?.trim()) throw new HttpError(400, "Chưa có nội dung phản hồi để duyệt");
    Object.assign(data, { replyDraft: draft, replyStatus: "APPROVED", approvedBy: ctx.user.name });
  }
  if (b.action === "unapprove") Object.assign(data, { replyStatus: c.replyDraft ? "DRAFT" : "NONE", approvedBy: null });
  if (b.action === "dismiss") data.hasOwnerReply = true; // đánh dấu đã xử lý nội bộ (không trả lời)
  await prisma.comment.update({ where: { id }, data });
  await audit(ctx, `comment.${b.action}`, "Comment", id);
  return NextResponse.json({ message: { draft: "Đã lưu nháp", approve: "Đã duyệt — có thể gửi", unapprove: "Đã bỏ duyệt", dismiss: "Đã đánh dấu đã xử lý" }[b.action] });
});
