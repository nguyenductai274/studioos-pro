import { handler, requireApi, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/metrics";
import { viewChannel } from "@/lib/stealth";
import { toXlsx, xlsxResponse } from "@/lib/excel";

export const GET = handler(async () => {
  const ctx = await requireApi();
  const chans = await prisma.channel.findMany({ where: channelWhere(ctx) });
  const ids = chans.map((c) => c.id);
  const users = new Map((await prisma.user.findMany({ where: { workspaceId: ctx.workspace.id } })).map((u) => [u.id, u.name]));
  const rows = await prisma.videoProject.findMany({ where: { workspaceId: ctx.workspace.id, isTemplate: false, OR: [{ channelId: { in: ids } }, { channelId: null }] }, orderBy: { updatedAt: "desc" } });
  const out = rows.map((p) => {
    const ch = chans.find((c) => c.id === p.channelId);
    return {
      "Tên dự án": p.title, Kênh: ch ? viewChannel(ch, ctx).displayName : "", "Trạng thái": STAGE_LABEL[p.stage], "Định dạng": p.format, "Chủ đề": p.topic ?? "", "Từ khóa chính": p.mainKeyword ?? "",
      "Người phụ trách": p.assigneeId ? (ctx.stealth ? "••••" : users.get(p.assigneeId) ?? "") : "", Deadline: p.deadline ?? "", "Ngày đăng dự kiến": p.plannedPublishAt ?? "",
      "Tiêu đề SEO": p.seoTitle ?? "", Tags: p.tags ?? "", Hashtags: p.hashtags ?? "", "Chi phí": ctx.stealthRevenue ? "•••" : p.cost ?? "", "Tiền tệ": p.costCurrency,
      "Video ID": ctx.stealth ? "" : p.youtubeVideoId ?? "", Thumbnail: p.thumbnailUrl ? "Có" : "Thiếu", "Cập nhật": p.updatedAt,
    };
  });
  return xlsxResponse(await toXlsx([{ name: "Video Projects", rows: out }]), `video-projects-${new Date().toISOString().slice(0, 10)}.xlsx`);
});
