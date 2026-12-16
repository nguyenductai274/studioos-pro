"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { bcls, inputCls, selectCls } from "./ui";
import type { WorkspaceSettings } from "@/lib/settings";

const TZ = [["Asia/Ho_Chi_Minh", "Việt Nam (ICT)"], ["America/New_York", "US Eastern"], ["America/Chicago", "US Central"], ["America/Los_Angeles", "US Pacific"], ["Asia/Tokyo", "Nhật Bản (JST)"], ["UTC", "UTC"]];

export function SettingsForm({ initial, canEdit }: { initial: WorkspaceSettings; canEdit: boolean }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast(); const router = useRouter();
  const L = ({ label, children, help }: { label: string; children: React.ReactNode; help?: string }) => <label className="block text-sm"><span className="mb-1 block text-xs font-medium text-muted">{label}</span>{children}{help && <span className="mt-0.5 block text-[11px] text-muted">{help}</span>}</label>;
  const n = (v: string) => (v === "" ? 0 : Number(v));
  const save = async () => {
    setBusy(true);
    try {
      const { fxUpdatedAt: _f, ...rest } = s;
      const r = await api<{ message: string }>("/api/settings", "PATCH", rest);
      toast(r.message, "ok"); router.refresh();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  };
  return (
    <fieldset disabled={!canEdit} className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        {L({ label: "Tên hiển thị workspace", children: <input className={inputCls} value={s.workspaceTitle} onChange={(e) => setS({ ...s, workspaceTitle: e.target.value })} /> })}
        {L({ label: "Giờ đăng mặc định", help: "Dùng khi kênh chưa đặt giờ riêng", children: <input type="time" className={inputCls} value={s.defaultPublishTime} onChange={(e) => setS({ ...s, defaultPublishTime: e.target.value })} /> })}
        {L({ label: "Múi giờ hiển thị", help: "Dữ liệu luôn lưu UTC", children: <select className={selectCls + " w-full"} value={s.displayTimezone} onChange={(e) => setS({ ...s, displayTimezone: e.target.value })}>{TZ.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> })}
        {L({ label: "Tạo lịch trước (ngày)", children: <select className={selectCls + " w-full"} value={s.scheduleHorizonDays} onChange={(e) => setS({ ...s, scheduleHorizonDays: Number(e.target.value) as 30 | 60 | 90 })}>{[30, 60, 90].map((d) => <option key={d} value={d}>{d} ngày</option>)}</select> })}
        {L({ label: "Nhắc trước giờ đăng (giờ)", children: <input type="number" className={inputCls} value={s.reminderHoursBefore} onChange={(e) => setS({ ...s, reminderHoursBefore: n(e.target.value) })} /> })}
        {L({ label: "Ân hạn trước khi tính trễ (giờ)", children: <input type="number" step="0.5" className={inputCls} value={s.lateGraceHours} onChange={(e) => setS({ ...s, lateGraceHours: n(e.target.value) })} /> })}
        {L({ label: "Tỷ giá 1 USD = ? VND (nhập tay)", children: <input type="number" className={inputCls} value={s.fxUsdVnd} onChange={(e) => setS({ ...s, fxUsdVnd: n(e.target.value) })} /> })}
      </div>
      <div>
        <div className="mb-2 text-sm font-semibold">Chủ sở hữu</div>
        <div className="grid gap-3 md:grid-cols-3">
          {(["name", "team", "department"] as const).map((k) => <div key={k}>{L({ label: { name: "Họ tên", team: "Team", department: "Phòng" }[k], children: <input className={inputCls} value={s.owner?.[k] ?? ""} onChange={(e) => setS({ ...s, owner: { name: "", team: "", department: "", ...s.owner, [k]: e.target.value } })} /> })}</div>)}
        </div>
      </div>
      <div>
        <div className="mb-2 text-sm font-semibold">Ngưỡng YPP mặc định (tham khảo — có thể ghi đè theo kênh)</div>
        <div className="grid gap-3 md:grid-cols-4">
          {L({ label: "Đầy đủ · subs", children: <input type="number" className={inputCls} value={s.ypp.fullTier.subscribers} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, fullTier: { ...s.ypp.fullTier, subscribers: n(e.target.value) } } })} /> })}
          {L({ label: "Đầy đủ · giờ xem 12 tháng", children: <input type="number" className={inputCls} value={s.ypp.fullTier.watchHours} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, fullTier: { ...s.ypp.fullTier, watchHours: n(e.target.value) } } })} /> })}
          {L({ label: "Đầy đủ · Shorts views 90 ngày", children: <input type="number" className={inputCls} value={s.ypp.fullTier.shortsViews90d} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, fullTier: { ...s.ypp.fullTier, shortsViews90d: n(e.target.value) } } })} /> })}
          <div />
          {L({ label: "Mở rộng · subs", children: <input type="number" className={inputCls} value={s.ypp.lowerTier.subscribers} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, lowerTier: { ...s.ypp.lowerTier, subscribers: n(e.target.value) } } })} /> })}
          {L({ label: "Mở rộng · video công khai 90 ngày", children: <input type="number" className={inputCls} value={s.ypp.lowerTier.publicUploads90d} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, lowerTier: { ...s.ypp.lowerTier, publicUploads90d: n(e.target.value) } } })} /> })}
          {L({ label: "Mở rộng · giờ xem", children: <input type="number" className={inputCls} value={s.ypp.lowerTier.watchHours} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, lowerTier: { ...s.ypp.lowerTier, watchHours: n(e.target.value) } } })} /> })}
          {L({ label: "Mở rộng · Shorts views 90 ngày", children: <input type="number" className={inputCls} value={s.ypp.lowerTier.shortsViews90d} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, lowerTier: { ...s.ypp.lowerTier, shortsViews90d: n(e.target.value) } } })} /> })}
        </div>
        {L({ label: "Ghi chú nguồn ngưỡng", children: <textarea className={inputCls + " mt-2"} value={s.ypp.verifiedNote} onChange={(e) => setS({ ...s, ypp: { ...s.ypp, verifiedNote: e.target.value } })} /> })}
      </div>
      <div className="space-y-1 text-sm">
        <div className="text-sm font-semibold">Phê duyệt</div>
        <label className="flex items-center gap-2"><input type="checkbox" checked disabled /> Phản hồi bình luận luôn cần duyệt trước khi gửi (bắt buộc, không tắt được)</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={s.approval.requireApprovalForMetadata} onChange={(e) => setS({ ...s, approval: { ...s.approval, requireApprovalForMetadata: e.target.checked } })} /> Checklist đăng video cần Reviewer/Manager duyệt</label>
      </div>
      {canEdit && <button className={bcls("primary")} disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu cài đặt"}</button>}
    </fieldset>
  );
}
