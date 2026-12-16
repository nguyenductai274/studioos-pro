"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useToast } from "./client";
import { bcls, inputCls } from "./ui";

export function YppEntryForm({ channelId }: { channelId: string }) {
  const [d, setD] = useState({ subscribers: "", publicWatchHours: "", shortsViews90d: "", publicUploads90d: "", reviewStatus: "", note: "" });
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  if (!open) return <button className={bcls("ghost", "text-xs")} onClick={() => setOpen(true)}>+ Nhập số liệu tab Kiếm tiền</button>;
  return (
    <form className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-line p-2 text-xs" onSubmit={async (e) => {
      e.preventDefault();
      try { await api("/api/ypp", "POST", { channelId, ...d, reviewStatus: d.reviewStatus || null }); toast("Đã lưu", "ok"); setOpen(false); router.refresh(); } catch (err) { toast((err as Error).message, "err"); }
    }}>
      <input className={inputCls} type="number" placeholder="Subscribers" value={d.subscribers} onChange={(e) => setD({ ...d, subscribers: e.target.value })} />
      <input className={inputCls} type="number" step="0.1" placeholder="Giờ xem công khai hợp lệ" value={d.publicWatchHours} onChange={(e) => setD({ ...d, publicWatchHours: e.target.value })} />
      <input className={inputCls} type="number" placeholder="Shorts views hợp lệ 90 ngày" value={d.shortsViews90d} onChange={(e) => setD({ ...d, shortsViews90d: e.target.value })} />
      <input className={inputCls} type="number" placeholder="Video công khai 90 ngày" value={d.publicUploads90d} onChange={(e) => setD({ ...d, publicUploads90d: e.target.value })} />
      <select className={inputCls} value={d.reviewStatus} onChange={(e) => setD({ ...d, reviewStatus: e.target.value })}><option value="">Trạng thái: giữ nguyên</option><option value="NOT_ELIGIBLE">Chưa đủ điều kiện</option><option value="ELIGIBLE">Đủ điều kiện</option><option value="IN_REVIEW">Đang xét duyệt</option><option value="MONETIZED">Đã bật kiếm tiền</option><option value="REJECTED">Bị từ chối</option></select>
      <input className={inputCls} placeholder="Ghi chú" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
      <div className="col-span-2 flex justify-end gap-2"><button type="button" className={bcls("ghost", "text-xs")} onClick={() => setOpen(false)}>Hủy</button><button className={bcls("primary", "text-xs")}>Lưu</button></div>
    </form>
  );
}
