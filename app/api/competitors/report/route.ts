import { NextResponse } from "next/server";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { viewsPerDay } from "@/lib/competitors";
import { audit } from "@/lib/audit";

// Tạo tác vụ AI "Báo cáo thị trường" chỉ từ dữ liệu công khai đã đồng bộ. Không cung cấp/đoán CTR, RPM, retention, doanh thu của đối thủ.
export const POST = handler(async () => {
  const ctx = await requireApi("content.edit");
  const comps = await prisma.competitor.findMany({ where: { workspaceId: ctx.workspace.id }, include: { videos: { orderBy: { publishedAt: "desc" }, take: 15 } } });
  const synced = comps.filter((c) => c.syncedAt);
  if (!synced.length) throw new HttpError(400, "Chưa có dữ liệu đối thủ đã đồng bộ — bấm Đồng bộ trước (cần YOUTUBE_API_KEY)");
  const data = synced.map((c) => ({
    channel: c.name, niche: c.niche, subscribers: c.hiddenSubscribers ? "ẩn" : c.subscriberCount, totalViews: c.viewCount, videos: c.videoCount, syncedAt: c.syncedAt?.toISOString(),
    recent: c.videos.map((v) => ({ title: v.title, publishedAt: v.publishedAt?.toISOString().slice(0, 10), durationMin: v.durationSec ? Math.round(v.durationSec / 60) : null, views: v.viewCount, viewsPerDay: Math.round(viewsPerDay(v) ?? 0) })),
  }));
  const prompt = `Bạn là chuyên gia chiến lược YouTube. Dưới đây là DỮ LIỆU CÔNG KHAI (YouTube Data API) của các kênh đối thủ.
Yêu cầu báo cáo thị trường (tiếng Việt):
1. Chủ đề/format đang hiệu quả (dựa trên views/ngày), độ dài video phổ biến, tần suất đăng.
2. Mẫu tiêu đề hiệu quả (phân tích cấu trúc, KHÔNG sao chép nguyên văn).
3. Khoảng trống nội dung và 10 ý tưởng gốc cho kênh của chúng tôi (không sao chép kịch bản/tài nguyên đối thủ).
4. Rủi ro (reused content, bão hòa ngách).
Quy tắc: tách rõ [DỮ KIỆN] (từ số liệu) và [SUY LUẬN]. Không bịa CTR, RPM, retention hay doanh thu của đối thủ — các số này không công khai.

DỮ LIỆU:
${JSON.stringify(data, null, 1)}`;
  const t = await prisma.aiTask.create({ data: { workspaceId: ctx.workspace.id, title: `Báo cáo thị trường đối thủ ${new Date().toISOString().slice(0, 10)}`, toolName: "Claude", prompt, status: "QUEUED", history: [{ at: new Date().toISOString(), by: ctx.user.name, action: "create" }] } });
  await audit(ctx, "ai.market_report", "AiTask", t.id);
  return NextResponse.json({ id: t.id, message: "Đã tạo tác vụ trong AI Command Center" });
});
