"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { Badge, bcls, ChannelDot, Empty, inputCls, selectCls } from "./ui";

export type CommentRow = {
  id: string; channel: { code: string; color: string; name: string; avatarUrl: string | null }; videoTitle: string | null; videoUrl: string | null;
  author: string | null; text: string; publishedAt: string | null; likeCount: number | null; sentiment: string | null; translation: string | null;
  replyDraft: string | null; replyStatus: string; approvedBy: string | null; replyError: string | null; hasOwnerReply: boolean;
};
const S_TONE: Record<string, "green" | "red" | "cyan" | "gray"> = { POSITIVE: "green", NEGATIVE: "red", QUESTION: "cyan", NEUTRAL: "gray" };
const S_LABEL: Record<string, string> = { POSITIVE: "Tích cực", NEGATIVE: "Tiêu cực", QUESTION: "Câu hỏi", NEUTRAL: "Trung tính" };
const R_LABEL: Record<string, string> = { NONE: "Chưa trả lời", DRAFT: "Nháp", APPROVED: "Đã duyệt", SENT: "Đã gửi", FAILED: "Gửi lỗi" };

function Item({ c, templates, canReply, aiReady, tz }: { c: CommentRow; templates: { name: string; body: string }[]; canReply: boolean; aiReady: boolean; tz: string }) {
  const [draft, setDraft] = useState(c.replyDraft ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();
  const call = async (key: string, url: string, method: string, body?: unknown, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key);
    try { const r = await api<{ message: string }>(url, method, body); toast(r.message, "ok"); router.refresh(); } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(null); }
  };
  const locked = c.replyStatus === "SENT";
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <ChannelDot code={c.channel.code} color={c.channel.color} avatar={c.channel.avatarUrl} size={20} />
        <b>{c.author ?? "Ẩn danh"}</b>
        <span className="text-muted">{c.publishedAt ? new Date(c.publishedAt).toLocaleString("vi-VN", { timeZone: tz }) : ""}</span>
        {c.likeCount ? <span className="text-muted">👍 {c.likeCount}</span> : null}
        {c.sentiment && <Badge tone={S_TONE[c.sentiment]}>{S_LABEL[c.sentiment]}</Badge>}
        <Badge tone={c.replyStatus === "SENT" ? "green" : c.replyStatus === "APPROVED" ? "cyan" : c.replyStatus === "FAILED" ? "red" : c.replyStatus === "DRAFT" ? "yellow" : "gray"}>{c.hasOwnerReply && c.replyStatus === "NONE" ? "Đã xử lý" : R_LABEL[c.replyStatus]}</Badge>
        {c.approvedBy && <span className="text-muted">duyệt bởi {c.approvedBy}</span>}
        <span className="ml-auto truncate text-muted">{c.videoUrl ? <a className="hover:underline" href={c.videoUrl} target="_blank" rel="noreferrer">{c.videoTitle ?? "video"}</a> : c.videoTitle}</span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm">{c.text}</p>
      {c.translation && <p className="mt-1 rounded-md bg-panel2 p-2 text-xs text-muted">🇻🇳 {c.translation}</p>}
      {c.replyError && <p className="mt-1 text-xs text-red-500">Lỗi gửi: {c.replyError}</p>}
      {canReply && !locked && (
        <div className="mt-2 space-y-2">
          <textarea className={inputCls + " min-h-[64px] text-sm"} placeholder="Nội dung phản hồi (nháp)…" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            {templates.length > 0 && <select className={selectCls + " text-xs"} value="" onChange={(e) => { const t = templates.find((x) => x.name === e.target.value); if (t) setDraft(t.body); }}><option value="">Chèn mẫu…</option>{templates.map((t) => <option key={t.name}>{t.name}</option>)}</select>}
            <button className={bcls("ghost", "text-xs")} disabled={!aiReady || !!busy} title={aiReady ? "" : "Cần ANTHROPIC_API_KEY"} onClick={() => call("ai", `/api/comments/${c.id}/ai`, "POST", { mode: "draft" })}>{busy === "ai" ? "…" : "AI gợi ý nháp"}</button>
            <button className={bcls("ghost", "text-xs")} disabled={!aiReady || !!busy} title={aiReady ? "" : "Cần ANTHROPIC_API_KEY"} onClick={() => call("tr", `/api/comments/${c.id}/ai`, "POST", { mode: "translate" })}>{busy === "tr" ? "…" : "Dịch"}</button>
            <button className={bcls("ghost", "text-xs")} disabled={!!busy || draft === (c.replyDraft ?? "")} onClick={() => call("d", `/api/comments/${c.id}`, "PATCH", { action: "draft", replyDraft: draft })}>Lưu nháp</button>
            {c.replyStatus !== "APPROVED"
              ? <button className={bcls("ghost", "text-xs")} disabled={!!busy || !draft.trim()} onClick={() => call("ap", `/api/comments/${c.id}`, "PATCH", { action: "approve", replyDraft: draft })}>✓ Duyệt</button>
              : <button className={bcls("ghost", "text-xs")} disabled={!!busy} onClick={() => call("un", `/api/comments/${c.id}`, "PATCH", { action: "unapprove" })}>Bỏ duyệt</button>}
            <button className={bcls("primary", "text-xs")} disabled={!!busy || c.replyStatus !== "APPROVED" || draft !== (c.replyDraft ?? "")} title={c.replyStatus !== "APPROVED" ? "Cần duyệt trước" : ""} onClick={() => call("s", `/api/comments/${c.id}/send`, "POST", undefined, `Gửi phản hồi này công khai lên YouTube?\n\n${draft}`)}>Gửi lên YouTube</button>
            {!c.hasOwnerReply && <button className={bcls("ghost", "text-xs")} disabled={!!busy} onClick={() => call("x", `/api/comments/${c.id}`, "PATCH", { action: "dismiss" })}>Đánh dấu đã xử lý</button>}
          </div>
        </div>
      )}
      {locked && c.replyDraft && <p className="mt-2 border-l-2 border-green-500 pl-2 text-xs">↳ {c.replyDraft}</p>}
    </div>
  );
}

export function CommentInbox({ rows, templates, canReply, aiReady, tz }: { rows: CommentRow[]; templates: { name: string; body: string }[]; canReply: boolean; aiReady: boolean; tz: string }) {
  if (!rows.length) return <Empty>Không có bình luận phù hợp. Bấm “Đồng bộ bình luận” (cần OAuth hoặc YOUTUBE_API_KEY).</Empty>;
  return <div className="space-y-2">{rows.map((c) => <Item key={c.id} c={c} templates={templates} canReply={canReply} aiReady={aiReady} tz={tz} />)}</div>;
}
