"use client";
import { useState } from "react";
import { dt } from "@/lib/format";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, CopyButton, useToast } from "./client";
import { Badge, bcls, Card, inputCls, Progress } from "./ui";
import { seoScore } from "@/lib/seo";
import { PUBLISH_CHECKLIST, CHECKLIST_DISCLAIMER, type ChecklistState } from "@/lib/checklist";
import { cn } from "@/lib/format";

type P = Record<string, unknown> & { id: string; checklist: ChecklistState | null; outputs: Record<string, string> | null };

const TABS = [["info", "Thông tin"], ["content", "Kịch bản & Prompt"], ["seo", "SEO & Thumbnail"], ["checklist", "Checklist xuất bản"], ["outputs", "Đầu ra Xưởng"]] as const;

export function ProjectEditor({ project, channels, users, stages, stageLabel, canEdit, canApprove, extraChecklist, presets }: {
  project: P; channels: { id: string; name: string; code: string }[]; users: { id: string; name: string }[]; stages: string[]; stageLabel: Record<string, string>;
  canEdit: boolean; canApprove: boolean; extraChecklist: string[]; presets: { key: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<string>("info");
  const toLocal = (v: unknown) => (v ? new Date(String(v)).toISOString().slice(0, 16) : "");
  const [d, setD] = useState<Record<string, unknown>>({ ...project, deadline: toLocal(project.deadline), plannedPublishAt: toLocal(project.plannedPublishAt) });
  const [cl, setCl] = useState<ChecklistState>(project.checklist ?? {});
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setD((x) => ({ ...x, [k]: v }));
  const s = (k: string) => (d[k] ?? "") as string;

  const save = async (extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const fields = ["title", "channelId", "topic", "stage", "format", "preset", "language", "market", "durationTargetMin", "referenceUrls", "mainKeyword", "script", "imagePrompts", "videoPrompts", "thumbnailPrompt", "voice", "music", "subtitle", "videoFileUrl", "thumbnailUrl", "seoTitle", "description", "tags", "hashtags", "pinnedComment", "assigneeId", "cost", "costCurrency", "notes", "youtubeVideoId"];
      const body: Record<string, unknown> = Object.fromEntries(fields.map((f) => [f, d[f] === "" ? null : d[f]]));
      body.durationTargetMin = d.durationTargetMin ? Number(d.durationTargetMin) : null;
      body.cost = d.cost === "" || d.cost === null || d.cost === undefined ? null : Number(d.cost);
      body.deadline = d.deadline ? new Date(String(d.deadline)).toISOString() : null;
      body.plannedPublishAt = d.plannedPublishAt ? new Date(String(d.plannedPublishAt)).toISOString() : null;
      await api(`/api/projects/${project.id}`, "PATCH", { ...body, checklist: cl, ...extra });
      toast("Đã lưu dự án", "ok");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  };

  const T = (k: string, label: string, rows = 8, copy = true) => (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs text-muted">{label}{copy && s(k) && <CopyButton text={s(k)} className="px-2 py-0.5 text-[11px]" />}</span>
      <textarea className={inputCls + " font-mono text-[13px]"} rows={rows} value={s(k)} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} />
    </label>
  );
  const I = (k: string, label: string, type = "text") => (
    <label className="block"><span className="mb-1 block text-xs text-muted">{label}</span><input className={inputCls} type={type} value={s(k)} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} /></label>
  );

  const seo = seoScore(s("seoTitle"), s("mainKeyword"), s("description"), s("tags"));
  const allItems = [...PUBLISH_CHECKLIST.map((x) => ({ key: x.key as string, label: x.label as string })), ...extraChecklist.map((l, i) => ({ key: `ch_${i}`, label: l + " (kênh)" }))];
  const done = allItems.filter((x) => cl[x.key]?.done).length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex overflow-x-auto rounded-lg border border-line">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={cn("whitespace-nowrap px-3 py-1.5 text-sm", tab === k ? "bg-red-600 text-white" : "hover:bg-panel2")}>{l}{k === "checklist" && ` (${done}/${allItems.length})`}</button>)}</div>
        <div className="ml-auto flex gap-2">
          <Link href={`/production?project=${project.id}`} className={bcls("purple")}>Mở Xưởng sản xuất</Link>
          {canEdit && <button className={bcls("ghost")} onClick={async () => { const r = await api<{ id: string; message: string }>(`/api/projects/${project.id}/duplicate`, "POST"); toast(r.message, "ok"); router.push(`/content/${r.id}`); }}>Sao chép</button>}
          {canEdit && <button className={bcls("ghost")} onClick={async () => { const r = await api<{ message: string }>(`/api/projects/${project.id}/duplicate?template=1`, "POST"); toast(r.message, "ok"); }}>Lưu thành template</button>}
          {canEdit && <button className={bcls("danger")} onClick={async () => { if (!confirm("Xóa dự án?")) return; await api(`/api/projects/${project.id}`, "DELETE"); router.push("/content"); }}>Xóa</button>}
          {canEdit && <button className={bcls("primary")} disabled={busy} onClick={() => save()}>{busy ? "Đang lưu…" : "Lưu"}</button>}
        </div>
      </div>

      {tab === "info" && (
        <Card className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-3">{I("title", "Tên dự án")}</div>
          <label><span className="mb-1 block text-xs text-muted">Kênh đăng</span><select className={inputCls} value={s("channelId")} onChange={(e) => set("channelId", e.target.value)} disabled={!canEdit}><option value="">—</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></label>
          <label><span className="mb-1 block text-xs text-muted">Trạng thái</span><select className={inputCls} value={s("stage")} onChange={(e) => set("stage", e.target.value)} disabled={!canEdit}>{stages.map((x) => <option key={x} value={x}>{stageLabel[x]}</option>)}</select></label>
          <label><span className="mb-1 block text-xs text-muted">Người phụ trách</span><select className={inputCls} value={s("assigneeId")} onChange={(e) => set("assigneeId", e.target.value)} disabled={!canEdit}><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label><span className="mb-1 block text-xs text-muted">Định dạng</span><select className={inputCls} value={s("format")} onChange={(e) => set("format", e.target.value)} disabled={!canEdit}><option value="LONG">Long (1920x1080 · 16:9 · 30fps)</option><option value="SHORT">Shorts (9:16)</option></select></label>
          <label><span className="mb-1 block text-xs text-muted">Preset</span><select className={inputCls} value={s("preset")} onChange={(e) => set("preset", e.target.value)} disabled={!canEdit}><option value="">—</option>{presets.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
          {I("topic", "Chủ đề")}
          {I("mainKeyword", "Từ khóa chính")}
          {I("language", "Ngôn ngữ")}
          {I("market", "Thị trường")}
          {I("durationTargetMin", "Thời lượng mục tiêu (phút)", "number")}
          {I("deadline", "Deadline", "datetime-local")}
          {I("plannedPublishAt", "Ngày đăng dự kiến", "datetime-local")}
          <div className="grid grid-cols-2 gap-2">{I("cost", "Chi phí", "number")}<label><span className="mb-1 block text-xs text-muted">Tiền tệ</span><select className={inputCls} value={s("costCurrency")} onChange={(e) => set("costCurrency", e.target.value)}><option>USD</option><option>VND</option></select></label></div>
          {I("videoFileUrl", "Link file video")}
          {I("youtubeVideoId", "YouTube Video ID (sau khi đăng)")}
          <div className="md:col-span-3">{T("referenceUrls", "Video tham khảo (mỗi dòng 1 link)", 3, false)}</div>
          <div className="md:col-span-3">{T("notes", "Ghi chú", 3, false)}</div>
        </Card>
      )}

      {tab === "content" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="lg:col-span-2">{T("script", "Kịch bản", 16)}</div>
          {T("imagePrompts", "Prompt hình ảnh")}
          {T("videoPrompts", "Prompt video")}
          {T("voice", "Voice-over script / ghi chú giọng đọc")}
          {T("subtitle", "Subtitle (SRT)")}
          {T("music", "Nhạc nền (tên track, link kho nhạc, giấy phép)", 4)}
          {T("thumbnailPrompt", "Prompt thumbnail", 4)}
        </div>
      )}

      {tab === "seo" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <label className="block"><span className="mb-1 flex justify-between text-xs text-muted">Tiêu đề SEO <span className={seo.length > 100 ? "text-red-500" : seo.length > 70 ? "text-amber-500" : ""}>{seo.length}/100</span></span><input className={inputCls} value={s("seoTitle")} onChange={(e) => set("seoTitle", e.target.value)} disabled={!canEdit} /></label>
            {T("description", "Description", 8)}
            <label className="block"><span className="mb-1 flex justify-between text-xs text-muted">Tags (phân tách dấu phẩy) <span className={s("tags").length > 500 ? "text-red-500" : ""}>{s("tags").length}/500</span></span><textarea className={inputCls} rows={3} value={s("tags")} onChange={(e) => set("tags", e.target.value)} disabled={!canEdit} /></label>
            {I("hashtags", "Hashtags")}
            {T("pinnedComment", "Bình luận ghim", 3)}
            {I("thumbnailUrl", "Link thumbnail (ảnh đã hoàn thiện)")}
          </div>
          <div className="space-y-3">
            <Card>
              <div className="text-xs text-muted">Điểm SEO nội bộ</div>
              <div className="font-mono text-3xl font-bold">{seo.score}<span className="text-base text-muted">/100</span></div>
              <Progress value={seo.score} color={seo.score >= 70 ? "#22c55e" : seo.score >= 40 ? "#f59e0b" : "#ef4444"} />
              <ul className="mt-2 space-y-1 text-xs">{seo.notes.map((n) => <li key={n}>• {n}</li>)}</ul>
              <p className="mt-2 text-[10px] text-muted">Điểm đánh giá nội bộ theo heuristic — không phải điểm chính thức của YouTube.</p>
            </Card>
            <Card>
              <div className="mb-2 text-xs text-muted">Preview thumbnail</div>
              {s("thumbnailUrl") ? (
                <div className="space-y-3">
                  <div><div className="mb-1 text-[10px] text-muted">Desktop</div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s("thumbnailUrl")} alt="" className="aspect-video w-full rounded-lg object-cover" /><div className="mt-1 line-clamp-2 text-sm font-semibold">{s("seoTitle") || s("title")}</div></div>
                  <div className="flex gap-2"><div className="w-40 shrink-0"><div className="mb-1 text-[10px] text-muted">Mobile</div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s("thumbnailUrl")} alt="" className="aspect-video w-full rounded object-cover" /></div><div className="line-clamp-3 pt-4 text-xs font-medium">{s("seoTitle") || s("title")}</div></div>
                </div>
              ) : <div className="text-sm text-muted">Chưa có link thumbnail.</div>}
              <Link href={`/seo?project=${project.id}`} className="mt-2 block text-xs text-cyan-500 hover:underline">So sánh phương án A/B tiêu đề & thumbnail →</Link>
            </Card>
          </div>
        </div>
      )}

      {tab === "checklist" && (
        <Card>
          <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-500">{CHECKLIST_DISCLAIMER}</div>
          <Progress value={(done / allItems.length) * 100} color="#22c55e" />
          <ul className="mt-3 divide-y divide-line">
            {allItems.map((it) => {
              const st = cl[it.key];
              const locked = it.key === "approved" && !canApprove;
              return (
                <li key={it.key} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4" disabled={!canEdit || locked} checked={Boolean(st?.done)} onChange={(e) => setCl({ ...cl, [it.key]: { ...st, done: e.target.checked } })} />
                  <span className={st?.done ? "text-muted line-through" : ""}>{it.label}</span>
                  {locked && <Badge>Manager/Reviewer</Badge>}
                  {st?.done && st.by && <span className="text-[11px] text-muted">✓ {st.by} · {st.at ? dt(st.at) : ""}</span>}
                  <input className={inputCls + " ml-auto w-64 py-1 text-xs"} placeholder="Ghi chú" value={st?.note ?? ""} onChange={(e) => setCl({ ...cl, [it.key]: { ...st, done: Boolean(st?.done), note: e.target.value } })} disabled={!canEdit} />
                </li>
              );
            })}
          </ul>
          {canEdit && <div className="mt-3 flex justify-end"><button className={bcls("primary")} onClick={() => save()}>Lưu checklist</button></div>}
        </Card>
      )}

      {tab === "outputs" && (
        <div className="space-y-3">
          {Object.keys(project.outputs ?? {}).length === 0 && <Card className="text-sm text-muted">Chưa có đầu ra. Dùng <Link href={`/production?project=${project.id}`} className="text-cyan-500">Xưởng sản xuất</Link> để tạo từng bước.</Card>}
          {Object.entries(project.outputs ?? {}).map(([k, v]) => (
            <Card key={k}><div className="mb-2 flex items-center justify-between text-sm font-semibold">{k}<CopyButton text={v} className="px-2 py-0.5 text-xs" /></div><pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs">{v}</pre></Card>
          ))}
        </div>
      )}
    </div>
  );
}
