import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { aiAvailable } from "@/lib/ai";
import { Card, PageHeader, SectionTitle, Stat } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { CommentInbox } from "@/components/CommentInbox";
import { ResourceManager } from "@/components/ResourceManager";

const STATUS: Record<string, { label: string; where: Prisma.CommentWhereInput }> = {
  open: { label: "Chưa trả lời", where: { hasOwnerReply: false, replyStatus: { in: ["NONE", "FAILED"] } } },
  draft: { label: "Nháp", where: { replyStatus: "DRAFT" } },
  approved: { label: "Chờ gửi (đã duyệt)", where: { replyStatus: "APPROVED" } },
  sent: { label: "Đã trả lời", where: { OR: [{ replyStatus: "SENT" }, { hasOwnerReply: true }] } },
  all: { label: "Tất cả", where: {} },
};

export default async function CommentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const settings = await getSettings(ctx.workspace.id);
  const channels = await loadChannels(ctx);
  const ids = channels.map((c) => c.id);
  const status = STATUS[sp.status ?? "open"] ? sp.status ?? "open" : "open";
  const channelId = sp.channel && ids.includes(sp.channel) ? sp.channel : undefined;
  const where: Prisma.CommentWhereInput = { channelId: channelId ?? { in: ids }, ...STATUS[status].where, ...(sp.sentiment ? { sentiment: sp.sentiment } : {}), ...(sp.q ? { OR: [{ text: { contains: sp.q, mode: "insensitive" } }, { author: { contains: sp.q, mode: "insensitive" } }] } : {}) };
  const [rows, counts, templates] = await Promise.all([
    prisma.comment.findMany({ where, orderBy: { publishedAt: "desc" }, take: 200 }),
    Promise.all(Object.entries(STATUS).map(async ([k, v]) => [k, await prisma.comment.count({ where: { channelId: channelId ?? { in: ids }, ...v.where } })] as const)),
    prisma.replyTemplate.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" } }),
  ]);
  const cnt = Object.fromEntries(counts);
  const chMap = new Map(channels.map((c) => [c.id, c]));
  const href = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ status, channel: channelId, sentiment: sp.sentiment, q: sp.q, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="Quản lý bình luận" subtitle="AI chỉ tạo nháp/bản dịch. Mọi phản hồi phải được duyệt bởi người có quyền trước khi gửi; giới hạn 20 phản hồi/giờ/kênh. Không tự động spam hay tạo tương tác giả."
      >{ctx.can("comments.reply") && !ctx.workspace.isDemo && <ActionButton url="/api/comments/sync" body={channelId ? { channelId } : {}} kind="primary">Đồng bộ bình luận</ActionButton>}</PageHeader>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {Object.entries(STATUS).map(([k, v]) => <Stat key={k} label={v.label} value={cnt[k]} href={href({ status: k })} accent={k === status ? "#e24d8b" : undefined} source="Comment đã đồng bộ" />)}
      </div>
      <Card className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <form className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="status" value={status} />
          <select name="channel" defaultValue={channelId ?? ""} className="rounded-md border border-line bg-panel px-2 py-1"><option value="">Tất cả kênh</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.displayName}</option>)}</select>
          <select name="sentiment" defaultValue={sp.sentiment ?? ""} className="rounded-md border border-line bg-panel px-2 py-1"><option value="">Mọi phân loại</option><option value="QUESTION">Câu hỏi</option><option value="POSITIVE">Tích cực</option><option value="NEGATIVE">Tiêu cực</option><option value="NEUTRAL">Trung tính</option></select>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Tìm nội dung/tác giả…" className="rounded-md border border-line bg-panel px-2 py-1" />
          <button className="rounded-md border border-line px-2 py-1">Lọc</button>
          {(channelId || sp.sentiment || sp.q) && <Link href={`?status=${status}`} className="text-muted hover:underline">Xóa lọc</Link>}
        </form>
        <span className="ml-auto text-muted">Phân loại cảm xúc là heuristic nội bộ theo từ khóa — có thể sai, sửa tay khi cần.</span>
      </Card>
      <div className="mt-4">
        <CommentInbox canReply={ctx.can("comments.reply") && !ctx.workspace.isDemo} aiReady={aiAvailable()} tz={settings.displayTimezone} templates={templates.map((t) => ({ name: t.name, body: t.body }))}
          rows={rows.map((r) => { const c = chMap.get(r.channelId)!; return {
            id: r.id, channel: { code: c.code, color: c.color, name: c.displayName, avatarUrl: c.avatarUrl ?? null },
            videoTitle: ctx.stealth ? "Video (ẩn)" : r.videoTitle, videoUrl: ctx.stealth || !r.videoYoutubeId ? null : `https://www.youtube.com/watch?v=${r.videoYoutubeId}&lc=${r.youtubeCommentId}`,
            author: r.author, text: r.text, publishedAt: r.publishedAt?.toISOString() ?? null, likeCount: r.likeCount, sentiment: r.sentiment, translation: r.translation,
            replyDraft: r.replyDraft, replyStatus: r.replyStatus, approvedBy: r.approvedBy, replyError: r.replyError, hasOwnerReply: r.hasOwnerReply,
          }; })} />
      </div>
      <SectionTitle>Mẫu phản hồi</SectionTitle>
      <ResourceManager resource="replyTemplate" canWrite={ctx.can("comments.reply")} createLabel="Thêm mẫu" fields={[{ name: "name", label: "Tên", required: true }, { name: "body", label: "Nội dung", type: "textarea", required: true }]} />
    </div>
  );
}
