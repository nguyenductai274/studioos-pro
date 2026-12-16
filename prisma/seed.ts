// Seed dữ liệu khởi tạo CHÍNH THỨC (không phải demo). Chạy nhiều lần không tạo trùng (upsert theo Channel ID).
// Không ghi đè các chỉnh sửa đã làm trên giao diện: bản ghi có sẵn chỉ được giữ nguyên.
import { PrismaClient, type FrequencyType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { AI_TOOLS, PRESETS } from "../lib/presets";

const prisma = new PrismaClient();
const d = (s: string) => {
  const [dd, mm, yy] = s.split("/");
  return new Date(`${yy}-${mm}-${dd}T00:00:00.000Z`);
};

const MUSIC_HG_URL = "https://docs.google.com/spreadsheets/d/1R9dx2ADdxc7lHdvWnfJf4qSuioF2gntxAyUNqrIGxLI/edit?usp=sharing";
const MUSIC_SHARED_URL = "https://docs.google.com/spreadsheets/d/1R9dx2ADdxc7lHdvWnfJf4qSuioF2gntxAyUNqrIGxLI/edit?pli=1&gid=941996319#gid=941996319";

type Seed = {
  code: string; name: string; id: string; net: string; topic: string;
  freq: FrequencyType; everyN?: number; weekdays?: number[]; freqLabel: string;
  start: string; received: string; created: string; profile: string; music: "HG" | "SHARED";
  brand: string | null; color: string; language?: string; languageNote?: string;
};

const CHANNELS: Seed[] = [
  { code: "01", name: "Unreal Wildlife", id: "UCWfxpYBkUJemlGEe9CQ03TQ", net: "GA cá nhân", topic: "Unreal Thuần", freq: "EVERY_N_DAYS", everyN: 2, freqLabel: "1 video/2 ngày", start: "17/11/2026", received: "28/10/2026", created: "28/10/2026", profile: "BG", music: "HG", brand: "Beyond The Wild", color: "#338ced" },
  { code: "02", name: "Unreal Deep World", id: "UCWEYMpW8azQTOXMsazVSkyA", net: "Hashtag", topic: "Unreal", freq: "EVERY_N_DAYS", everyN: 2, freqLabel: "1 video/2 ngày", start: "19/11/2026", received: "18/11/2026", created: "16/11/2026", profile: "KAINOS", music: "SHARED", brand: null, color: "#e76624" },
  { code: "03", name: "What If Universe", id: "UC8ONpStIsty7ja_SXdQHfKQ", net: "GA", topic: "Unreal Báo Đài", freq: "WEEKDAYS", weekdays: [1, 5], freqLabel: "2 video/tuần (Thứ 2, Thứ 6)", start: "03/12/2026", received: "01/12/2026", created: "26/11/2026", profile: "BG", music: "SHARED", brand: null, color: "#00a888" },
  { code: "04", name: "Deep Earth Desk", id: "UCAqA3dg9gJ_9kRoG4n8CulA", net: "GA", topic: "Unreal Báo Đài", freq: "EVERY_N_DAYS", everyN: 2, freqLabel: "1 video/2 ngày", start: "30/10/2026", received: "19/11/2026", created: "27/10/2026", profile: "BG", music: "SHARED", brand: null, color: "#d28e05" },
  { code: "05", name: "もしも - What IF", id: "UCqJyZ7T8yAHBBEq0rbNLb5Q", net: "GA", topic: "Unreal Báo Đài", freq: "WEEKDAYS", weekdays: [1, 5], freqLabel: "2 video/tuần (Thứ 2, Thứ 6)", start: "07/12/2026", received: "07/12/2026", created: "07/12/2026", profile: "BG", music: "SHARED", brand: null, color: "#e24d8b", language: "ja", languageNote: "Tiếng Nhật (cần xác nhận)" },
  { code: "06", name: "Deep Theory Ocean", id: "UC_nczoDR9wNAVdNi7LpiKNQ", net: "GA", topic: "Unreal Báo Đài", freq: "EVERY_N_DAYS", everyN: 2, freqLabel: "1 video/2 ngày", start: "09/12/2026", received: "08/12/2026", created: "08/12/2026", profile: "BG", music: "SHARED", brand: null, color: "#0aac23" },
  { code: "07", name: "深度論", id: "UC83oR2sC-s7fyST-tFfqMFw", net: "GA", topic: "Unreal Báo Đài", freq: "EVERY_N_DAYS", everyN: 2, freqLabel: "1 video/2 ngày", start: "01/12/2026", received: "05/12/2026", created: "05/08/2017", profile: "BG", music: "SHARED", brand: null, color: "#9887ef", language: "ja", languageNote: "Tiếng Nhật (cần xác nhận)" },
  { code: "08", name: "星々の記録", id: "UCtB3byQWDcr-cph9vD7_-Hw", net: "GA", topic: "Unreal Báo Đài", freq: "EVERY_N_DAYS", everyN: 2, freqLabel: "1 video/2 ngày", start: "30/11/2026", received: "30/11/2026", created: "26/11/2026", profile: "BG", music: "SHARED", brand: null, color: "#eb6263", language: "ja", languageNote: "Tiếng Nhật (cần xác nhận)" },
];

export const AUTOMATIONS = [
  { key: "yt_sync", name: "Đồng bộ YouTube định kỳ", cron: "15 */6 * * *", action: "SYNC_YOUTUBE", description: "Lấy thống kê kênh, video, snapshot ngày, Analytics (nếu có OAuth)." },
  { key: "schedule_generate", name: "Tạo lịch đăng & đối chiếu", cron: "5 0 * * *", action: "GENERATE_SCHEDULE", description: "Sinh lịch theo tần suất từng kênh (không ghi đè lịch chỉnh tay) và đối chiếu với video thực tế." },
  { key: "daily_report", name: "Báo cáo tăng trưởng hằng ngày", cron: "30 21 * * *", action: "DAILY_REPORT", description: "Tổng hợp báo cáo công việc + tăng trưởng, tạo thông báo; gửi Telegram nếu cấu hình." },
  { key: "weekly_market", name: "Tổng hợp thị trường hằng tuần", cron: "0 9 * * 1", action: "SYNC_COMPETITORS", description: "Đồng bộ đối thủ, ghi snapshot để tính tốc độ tăng view." },
  { key: "viral_detect", name: "Phát hiện video tăng trưởng mạnh", cron: "45 */6 * * *", action: "DETECT_VIRAL", description: "So sánh snapshot video: tăng > 3 lần trung bình kênh → cảnh báo." },
  { key: "late_alert", name: "Cảnh báo video trễ lịch / sắp đăng chưa sẵn sàng", cron: "0 * * * *", action: "LATE_ALERT", description: "Slot quá hạn chưa có video; slot trong N giờ tới thiếu video/thumbnail." },
  { key: "inactive_alert", name: "Cảnh báo kênh ngừng đăng", cron: "0 10 * * *", action: "INACTIVE_ALERT", description: "Kênh không có video mới quá 2 lần chu kỳ đăng." },
  { key: "quota_alert", name: "Cảnh báo API quota", cron: "*/30 * * * *", action: "QUOTA_ALERT", description: "Quota YouTube Data API dùng > 80%." },
  { key: "oauth_alert", name: "Cảnh báo OAuth hết hạn / bị thu hồi", cron: "20 */3 * * *", action: "OAUTH_CHECK", description: "Thử refresh token, cảnh báo khi lỗi." },
  { key: "ypp_reminder", name: "Nhắc tiến độ kiếm tiền", cron: "0 9 * * 1", action: "YPP_REMINDER", description: "Tóm tắt tiến độ YPP từng kênh, nhắc cập nhật số liệu tab Kiếm tiền." },
  { key: "db_backup", name: "Backup database (JSON)", cron: "0 3 * * *", action: "BACKUP", description: "Xuất dữ liệu workspace ra thư mục backups/." },
];

async function main() {
  const ws = await prisma.workspace.upsert({
    where: { slug: "duc-tai" },
    create: { name: "ĐỨC TÀI – YOUTUBE COMMAND CENTER", slug: "duc-tai", timezone: "Asia/Ho_Chi_Minh" },
    update: {},
  });

  // Tài khoản quản trị: email/mật khẩu lấy từ biến môi trường, không hardcode.
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@studioos.local").toLowerCase();
  const pw = process.env.SEED_ADMIN_PASSWORD;
  const existing = await prisma.user.findUnique({ where: { email } });
  const owner = existing ?? await prisma.user.create({
    data: {
      workspaceId: ws.id,
      email,
      name: "Nguyễn Đình Đức Tài",
      role: "SUPER_ADMIN",
      team: "Hải My",
      department: "An Phước",
      passwordHash: pw ? await bcrypt.hash(pw, 12) : null,
    },
  });
  if (!pw && !existing) console.warn("⚠ SEED_ADMIN_PASSWORD chưa đặt — tài khoản admin chưa có mật khẩu, hãy chạy: npm run user:password");

  for (const [key, value] of Object.entries({
    ...DEFAULT_SETTINGS,
    workspaceTitle: "STUDIOOS PRO",
    owner: { name: "Nguyễn Đình Đức Tài", team: "Hải My", department: "An Phước" },
  })) {
    await prisma.setting.upsert({ where: { workspaceId_key: { workspaceId: ws.id, key } }, create: { workspaceId: ws.id, key, value: value as object }, update: {} });
  }

  const hg = await prisma.musicLibrary.upsert({
    where: { workspaceId_name: { workspaceId: ws.id, name: "Cinematic HG" } },
    create: { workspaceId: ws.id, name: "Cinematic HG", url: MUSIC_HG_URL, notes: "Kho nhạc riêng của Unreal Wildlife" },
    update: {},
  });
  const shared = await prisma.musicLibrary.upsert({
    where: { workspaceId_name: { workspaceId: ws.id, name: "Cinematic BG, HG" } },
    create: { workspaceId: ws.id, name: "Cinematic BG, HG", url: MUSIC_SHARED_URL, notes: "Kho nhạc dùng chung cho Channel 02–08" },
    update: {},
  });

  const groups: Record<string, string> = {};
  for (const [name, color] of [["Unreal", "#22c55e"], ["Unreal Báo Đài", "#a855f7"], ["Thị trường Nhật", "#ec4899"]] as const) {
    const g = await prisma.channelGroup.upsert({ where: { workspaceId_name: { workspaceId: ws.id, name } }, create: { workspaceId: ws.id, name, color }, update: {} });
    groups[name] = g.id;
  }

  for (const [i, c] of CHANNELS.entries()) {
    const found = await prisma.channel.findUnique({ where: { youtubeChannelId: c.id } });
    if (found) {
      console.log(`= ${c.code} ${c.name} đã tồn tại (giữ nguyên chỉnh sửa)`);
      continue;
    }
    const ch = await prisma.channel.create({
      data: {
        workspaceId: ws.id,
        youtubeChannelId: c.id,
        code: c.code,
        sortOrder: i + 1,
        name: c.name,
        color: c.color,
        netName: c.net,
        brandName: c.brand,
        topic: c.topic,
        project: c.topic,
        createdDate: d(c.created),
        receivedDate: d(c.received),
        startPostingDate: d(c.start),
        receiveProfile: c.profile,
        managerId: owner.id,
        groupId: c.language === "ja" ? groups["Thị trường Nhật"] : c.topic === "Unreal Báo Đài" ? groups["Unreal Báo Đài"] : groups["Unreal"],
        language: c.language ?? null,
        languageNote: c.languageNote ?? null,
        frequencyType: c.freq,
        frequencyEveryN: c.everyN ?? null,
        frequencyWeekdays: c.weekdays ?? [],
        frequencyLabel: c.freqLabel,
        timezone: "Asia/Ho_Chi_Minh",
      },
    });
    await prisma.channelMusicLibrary.create({ data: { channelId: ch.id, musicLibraryId: c.music === "HG" ? hg.id : shared.id } });
    console.log(`+ ${c.code} ${c.name}`);
  }

  for (const t of AI_TOOLS) {
    await prisma.aiTool.upsert({ where: { workspaceId_name: { workspaceId: ws.id, name: t.name } }, create: { workspaceId: ws.id, ...t, url: t.url ?? null, vendor: t.vendor ?? null }, update: {} });
  }
  for (const a of AUTOMATIONS) {
    await prisma.automation.upsert({ where: { workspaceId_key: { workspaceId: ws.id, key: a.key } }, create: { workspaceId: ws.id, ...a, enabled: false }, update: {} });
  }
  // Đối thủ tham khảo: chưa có Channel ID — dùng nút "Đồng bộ" để tra cứu (cần YOUTUBE_API_KEY)
  for (const name of ["OctoLabYT", "Easy English Practice", "Sleepless Historian"]) {
    const ex = await prisma.competitor.findFirst({ where: { workspaceId: ws.id, name } });
    if (!ex) await prisma.competitor.create({ data: { workspaceId: ws.id, name, notes: "Danh sách tham khảo ban đầu — cần xác minh Channel ID" } });
  }
  for (const r of [
    { name: "Cảm ơn (EN)", body: "Thank you so much for watching! 🙏" },
    { name: "Cảm ơn (JA)", body: "ご視聴ありがとうございます！" },
    { name: "Trả lời câu hỏi", body: "Great question! We'll cover this in an upcoming video." },
  ]) {
    const ex = await prisma.replyTemplate.findFirst({ where: { workspaceId: ws.id, name: r.name } });
    if (!ex) await prisma.replyTemplate.create({ data: { workspaceId: ws.id, ...r } });
  }
  console.log(`Presets: ${PRESETS.map((p) => p.name).join(", ")}`);
  console.log("Seed hoàn tất.");
}

main().finally(() => prisma.$disconnect());
