import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { loadComment } from "@/lib/comment-access";
import { getAccessToken, ytData } from "@/lib/youtube";
import { rateLimit } from "@/lib/ratelimit";

// Gửi phản hồi ĐÃ DUYỆT lên YouTube (comments.insert, 50 quota units). Giới hạn tần suất để tránh spam.
export const POST = handler(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await requireApi("comments.reply");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo không gửi lên YouTube");
  const c = await loadComment(ctx, id);
  if (c.replyStatus === "SENT") throw new HttpError(409, "Đã gửi trước đó");
  if (c.replyStatus !== "APPROVED" || !c.replyDraft) throw new HttpError(400, "Phản hồi phải được duyệt trước khi gửi");
  if (!rateLimit(`csend:${c.channelId}`, 20, 60 * 60_000)) throw new HttpError(429, "Giới hạn an toàn: tối đa 20 phản hồi/giờ/kênh");
  const token = await getAccessToken(c.channelId);
  if (!token) throw new HttpError(400, "Kênh chưa kết nối OAuth (cần quyền youtube.force-ssl)");
  try {
    await ytData(ctx.workspace.id, "comments", { part: "snippet" }, { accessToken: token }, "POST", { snippet: { parentId: c.youtubeCommentId, textOriginal: c.replyDraft } });
    await prisma.comment.update({ where: { id }, data: { replyStatus: "SENT", repliedAt: new Date(), hasOwnerReply: true, replyError: null } });
    await audit(ctx, "comment.send", "Comment", id, { approvedBy: c.approvedBy }, await clientIp());
    return NextResponse.json({ message: "Đã gửi phản hồi lên YouTube" });
  } catch (e) {
    await prisma.comment.update({ where: { id }, data: { replyStatus: "FAILED", replyError: (e as Error).message } });
    throw new HttpError(502, (e as Error).message);
  }
});
