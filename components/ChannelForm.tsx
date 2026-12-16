"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { bcls, inputCls } from "./ui";
import { TIMEZONES } from "@/lib/time";

type Opt = { id: string; name: string };
const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export type ChannelFormValue = Record<string, unknown> & { config?: Record<string, unknown> | null };

export function ChannelForm({ initial, groups, users, music, configFields, canAssign, mode, stealth }: {
  initial?: ChannelFormValue;
  groups: Opt[];
  users: Opt[];
  music: Opt[];
  configFields: { key: string; label: string; textarea?: boolean }[];
  canAssign: boolean;
  mode: "create" | "edit";
  stealth?: boolean;
}) {
  const [v, setV] = useState<ChannelFormValue>(() => ({
    frequencyType: "EVERY_N_DAYS", frequencyEveryN: 2, frequencyWeekdays: [], timezone: "Asia/Ho_Chi_Minh", status: "ACTIVE", monetizationStatus: "UNKNOWN",
    musicLibraryIds: [], assigneeIds: [], config: {}, ...initial,
  }));
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const set = (k: string, val: unknown) => setV((x) => ({ ...x, [k]: val }));
  const str = (k: string) => (v[k] ?? "") as string;
  const F = ({ k, label, type = "text", ph }: { k: string; label: string; type?: string; ph?: string }) => (
    <label><span className="mb-1 block text-xs text-muted">{label}</span><input className={inputCls} type={type} value={str(k)} placeholder={ph ?? "Chưa cập nhật"} onChange={(e) => set(k, e.target.value)} /></label>
  );
  const toggleArr = (k: string, id: string | number) => {
    const arr = (v[k] as (string | number)[]) ?? [];
    set(k, arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  };

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const payload: Record<string, unknown> = { ...v };
          for (const k of ["id", "workspaceId", "createdAt", "updatedAt", "subscriberCount", "viewCount", "videoCount", "statsSyncedAt", "statsSource", "lastSyncError", "hiddenSubscribers", "avatarUrl", "sortOrder", "yppTargets"]) delete payload[k];
          if (stealth) delete payload.youtubeChannelId, delete payload.name, delete payload.handle, delete payload.brandName;
          if (mode === "create") {
            const r = await api<{ id: string; message: string }>("/api/channels", "POST", payload);
            toast(r.message, "ok");
            router.push(`/channels/${r.id}`);
          } else {
            const r = await api<{ message: string }>(`/api/channels/${initial!.id}`, "PATCH", payload);
            toast(r.message, "ok");
            router.refresh();
          }
        } catch (err) {
          toast((err as Error).message, "err");
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset className="grid gap-3 md:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">Thông tin kênh</legend>
        {!stealth && F({ k: "name", label: "Tên kênh *" })}
        {!stealth && F({ k: "youtubeChannelId", label: "Channel ID * (UC…)" })}
        {!stealth && F({ k: "handle", label: "Handle", ph: "@handle (tự cập nhật khi sync)" })}
        {F({ k: "code", label: "Mã kênh (Stealth)", ph: "01" })}
        <label><span className="mb-1 block text-xs text-muted">Màu nhận diện</span><input type="color" className="h-[34px] w-full rounded-lg border border-line bg-bg" value={str("color") || "#ef4444"} onChange={(e) => set("color", e.target.value)} /></label>
        {F({ k: "netName", label: "Tên Net (GA)" })}
        {!stealth && F({ k: "brandName", label: "Tên kênh thương hiệu" })}
        {F({ k: "topic", label: "Chủ đề" })}
        {F({ k: "project", label: "Dự án" })}
        {F({ k: "createdDate", label: "Ngày tạo kênh", type: "date" })}
        {F({ k: "receivedDate", label: "Ngày nhận kênh", type: "date" })}
        {F({ k: "receiveProfile", label: "Hồ sơ nhận kênh" })}
        <label><span className="mb-1 block text-xs text-muted">Người quản lý</span><select className={inputCls} value={str("managerId")} onChange={(e) => set("managerId", e.target.value)}><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label><span className="mb-1 block text-xs text-muted">Nhóm kênh</span><select className={inputCls} value={str("groupId")} onChange={(e) => set("groupId", e.target.value)}><option value="">—</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        {F({ k: "targetMarket", label: "Thị trường mục tiêu", ph: "VD: US, JP" })}
        {F({ k: "language", label: "Ngôn ngữ (mã)", ph: "en / ja / vi" })}
        {F({ k: "languageNote", label: "Ghi chú ngôn ngữ" })}
        <label><span className="mb-1 block text-xs text-muted">Trạng thái kênh</span><select className={inputCls} value={str("status")} onChange={(e) => set("status", e.target.value)}><option value="ACTIVE">Hoạt động</option><option value="PAUSED">Tạm dừng</option><option value="ARCHIVED">Lưu trữ</option></select></label>
        <label><span className="mb-1 block text-xs text-muted">Trạng thái kiếm tiền</span><select className={inputCls} value={str("monetizationStatus")} onChange={(e) => set("monetizationStatus", e.target.value)}>
          {Object.entries({ UNKNOWN: "Chưa cập nhật", NOT_ELIGIBLE: "Chưa đủ điều kiện", ELIGIBLE: "Đủ điều kiện", IN_REVIEW: "Đang xét duyệt", MONETIZED: "Đã bật kiếm tiền", REJECTED: "Bị từ chối" }).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
        <label className="md:col-span-3"><span className="mb-1 block text-xs text-muted">Mục tiêu phát triển</span><textarea className={inputCls} rows={2} value={str("goals")} onChange={(e) => set("goals", e.target.value)} /></label>
        <label className="md:col-span-3"><span className="mb-1 block text-xs text-muted">Ghi chú</span><textarea className={inputCls} rows={2} value={str("notes")} onChange={(e) => set("notes", e.target.value)} /></label>
      </fieldset>

      <fieldset className="grid gap-3 md:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">Tần suất & lịch đăng</legend>
        <label><span className="mb-1 block text-xs text-muted">Kiểu tần suất</span><select className={inputCls} value={str("frequencyType")} onChange={(e) => set("frequencyType", e.target.value)}>
          <option value="EVERY_N_DAYS">Mỗi N ngày (mốc = ngày bắt đầu đăng)</option><option value="WEEKDAYS">Thứ cố định trong tuần</option><option value="MANUAL">Thủ công</option>
        </select></label>
        {v.frequencyType === "EVERY_N_DAYS" && <label><span className="mb-1 block text-xs text-muted">N ngày</span><input type="number" min={1} className={inputCls} value={String(v.frequencyEveryN ?? 2)} onChange={(e) => set("frequencyEveryN", Number(e.target.value))} /></label>}
        {v.frequencyType === "WEEKDAYS" && (
          <div><span className="mb-1 block text-xs text-muted">Các thứ đăng</span><div className="flex gap-1">{WD.map((w, i) => (
            <button type="button" key={i} onClick={() => toggleArr("frequencyWeekdays", i)} className={`rounded px-2 py-1 text-xs ${(v.frequencyWeekdays as number[]).includes(i) ? "bg-red-600 text-white" : "border border-line"}`}>{w}</button>
          ))}</div></div>
        )}
        {F({ k: "startPostingDate", label: "Bắt đầu đăng (mốc lịch)", type: "date" })}
        {F({ k: "frequencyLabel", label: "Mô tả tần suất", ph: "1 video/2 ngày" })}
        {F({ k: "publishTime", label: "Giờ đăng riêng (trống = mặc định)", type: "time" })}
        <label><span className="mb-1 block text-xs text-muted">Timezone kênh</span><select className={inputCls} value={str("timezone")} onChange={(e) => set("timezone", e.target.value)}>{TIMEZONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm md:col-span-3"><input type="checkbox" checked={Boolean((v.config as Record<string, unknown>)?.scheduleCountsShorts)} onChange={(e) => set("config", { ...(v.config ?? {}), scheduleCountsShorts: e.target.checked })} />Tính cả Shorts khi đối chiếu lịch đăng (mặc định chỉ video dài)</label>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Kho nhạc</legend>
        <div className="flex flex-wrap gap-2">{music.map((m) => (
          <label key={m.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-sm"><input type="checkbox" checked={(v.musicLibraryIds as string[]).includes(m.id)} onChange={() => toggleArr("musicLibraryIds", m.id)} />{m.name}</label>
        ))}{music.length === 0 && <span className="text-sm text-muted">Chưa có kho nhạc (thêm tại Thư viện tài nguyên)</span>}</div>
      </fieldset>

      {canAssign && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Nhân sự được phân công (giới hạn quyền xem theo kênh)</legend>
          <div className="flex flex-wrap gap-2">{users.map((u) => (
            <label key={u.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-sm"><input type="checkbox" checked={(v.assigneeIds as string[]).includes(u.id)} onChange={() => toggleArr("assigneeIds", u.id)} />{u.name}</label>
          ))}</div>
        </fieldset>
      )}

      <fieldset className="grid gap-3 md:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Cấu hình sản xuất riêng của kênh</legend>
        {configFields.map((f) => (
          <label key={f.key} className={f.textarea ? "md:col-span-1" : ""}>
            <span className="mb-1 block text-xs text-muted">{f.label}</span>
            {f.textarea ? (
              <textarea className={inputCls} rows={3} value={String((v.config as Record<string, unknown>)?.[f.key] ?? "")} onChange={(e) => set("config", { ...(v.config ?? {}), [f.key]: e.target.value })} />
            ) : (
              <input className={inputCls} value={String((v.config as Record<string, unknown>)?.[f.key] ?? "")} onChange={(e) => set("config", { ...(v.config ?? {}), [f.key]: e.target.value })} />
            )}
          </label>
        ))}
      </fieldset>

      <div className="flex justify-end"><button className={bcls("primary")} disabled={busy}>{busy ? "Đang lưu…" : mode === "create" ? "Thêm kênh" : "Lưu thay đổi"}</button></div>
    </form>
  );
}
