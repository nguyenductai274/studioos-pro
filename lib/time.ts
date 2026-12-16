import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const TIMEZONES = [
  { id: "Asia/Ho_Chi_Minh", label: "Việt Nam (ICT)" },
  { id: "America/New_York", label: "Mỹ – Miền Đông (ET)" },
  { id: "America/Chicago", label: "Mỹ – Miền Trung (CT)" },
  { id: "America/Los_Angeles", label: "Mỹ – Miền Tây (PT)" },
  { id: "Asia/Tokyo", label: "Nhật Bản (JST)" },
  { id: "UTC", label: "UTC" },
];

/** Date (@db.Date, lưu UTC 00:00) -> "YYYY-MM-DD" */
export function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" -> Date UTC 00:00 (dùng cho cột @db.Date) */
export function keyToDate(k: string): Date {
  return new Date(k + "T00:00:00.000Z");
}

export function addDaysKey(k: string, n: number): string {
  const d = keyToDate(k);
  d.setUTCDate(d.getUTCDate() + n);
  return dateKey(d);
}

export function diffDaysKey(a: string, b: string): number {
  return Math.round((keyToDate(a).getTime() - keyToDate(b).getTime()) / 86400000);
}

/** Thứ trong tuần của ngày lịch (0=CN) */
export function weekdayOfKey(k: string): number {
  return keyToDate(k).getUTCDay();
}

/** Ngày lịch hôm nay tại timezone */
export function todayKey(tz: string, now = new Date()): string {
  return formatInTimeZone(now, tz, "yyyy-MM-dd");
}

/** Ngày lịch của một thời điểm UTC tại timezone */
export function localDateKey(d: Date, tz: string): string {
  return formatInTimeZone(d, tz, "yyyy-MM-dd");
}

/** Ghép ngày + giờ địa phương (có DST) -> Date UTC */
export function zonedToUtc(dateK: string, hhmm: string, tz: string): Date {
  return fromZonedTime(`${dateK}T${hhmm}:00`, tz);
}

export function fmt(d: Date | string | null | undefined, tz: string, pattern = "dd/MM/yyyy HH:mm"): string {
  if (!d) return "—";
  return formatInTimeZone(typeof d === "string" ? new Date(d) : d, tz, pattern);
}

/** Hiển thị ngày dạng dd/MM/yyyy cho cột @db.Date */
export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "Chưa cập nhật";
  const k = typeof d === "string" ? d.slice(0, 10) : dateKey(d);
  const [y, m, dd] = k.split("-");
  return `${dd}/${m}/${y}`;
}

/** "dd/MM/yyyy" -> "YYYY-MM-DD" */
export function parseVnDate(s: string): string {
  const [d, m, y] = s.split("/");
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

export function pacificDateKey(now = new Date()) {
  return formatInTimeZone(now, "America/Los_Angeles", "yyyy-MM-dd");
}
