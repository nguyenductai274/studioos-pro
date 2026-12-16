// Workspace DEMO tách biệt hoàn toàn khỏi dữ liệu thật. Mọi số liệu ở đây là GIẢ LẬP, được gắn nhãn rõ ràng.
// Chạy: npm run db:seed:demo   ·   Xóa: npm run db:seed:demo -- --reset
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_SLUG = "demo";
const COLORS = ["#338ced", "#e76624", "#00a888"];

function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296); }

async function main() {
  const existing = await prisma.workspace.findUnique({ where: { slug: DEMO_SLUG } });
  if (existing && !existing.isDemo) throw new Error("Slug 'demo' đang được dùng bởi workspace thật — dừng lại");
  if (existing) {
    await prisma.workspace.delete({ where: { id: existing.id } }); // cascade toàn bộ dữ liệu demo
    console.log("- Đã xóa workspace demo cũ");
  }
  if (process.argv.includes("--reset")) return;
  const ws = await prisma.workspace.create({ data: { name: "DEMO — Dữ liệu giả lập", slug: DEMO_SLUG, isDemo: true, timezone: "Asia/Ho_Chi_Minh" } });
  await prisma.setting.create({ data: { workspaceId: ws.id, key: "workspaceTitle", value: "STUDIOOS PRO · DEMO" } });
  const r = rng(42);
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const code = String(i + 1).padStart(2, "0");
    const ch = await prisma.channel.create({ data: {
      workspaceId: ws.id, youtubeChannelId: `UCdemo${"0".repeat(17)}${i + 1}`, code, sortOrder: i + 1, name: `[DEMO] Kênh mẫu ${code}`, color: COLORS[i],
      topic: ["Wildlife", "History Sleep", "Space"][i], frequencyType: "EVERY_N_DAYS", frequencyEveryN: 2, frequencyLabel: "1 video / 2 ngày",
      startPostingDate: new Date(today.getTime() - 60 * 86400000), notes: "Dữ liệu giả lập để trình diễn — không phải số liệu YouTube thật.", statsSource: "DEMO (giả lập)",
    } });
    let subs = 200 + Math.floor(r() * 800), views = 20000 + Math.floor(r() * 50000);
    for (let d = 45; d >= 0; d--) {
      subs += Math.floor(r() * 25); views += Math.floor(800 + r() * 4000);
      await prisma.channelMetric.create({ data: { channelId: ch.id, date: new Date(today.getTime() - d * 86400000), subscriberCount: subs, viewCount: views, videoCount: Math.floor((45 - d) / 2) + 5, source: "DEMO" } });
    }
    await prisma.channel.update({ where: { id: ch.id }, data: { subscriberCount: subs, viewCount: views, videoCount: 27, statsSyncedAt: new Date() } });
    for (let v = 0; v < 8; v++) {
      const published = new Date(today.getTime() - (v * 2 + 1) * 86400000 + 12 * 3600000);
      await prisma.video.create({ data: { channelId: ch.id, youtubeVideoId: `demo${i}${v}xxxxxx`.slice(0, 11), title: `[DEMO] Video mẫu ${v + 1} — ${ch.topic}`, publishedAt: published, durationSec: 600 + Math.floor(r() * 900), isShort: false, viewCount: Math.floor(500 + r() * 20000), likeCount: Math.floor(r() * 800), commentCount: Math.floor(r() * 90), privacyStatus: "public" } });
    }
    for (const [k, stage] of [["Ý tưởng mẫu", "IDEA"], ["Kịch bản mẫu", "SCRIPT"], ["Đang dựng mẫu", "EDIT"]] as const) {
      await prisma.videoProject.create({ data: { workspaceId: ws.id, channelId: ch.id, title: `[DEMO] ${k} #${code}`, stage, preset: "Unreal Wildlife" } });
    }
  }
  console.log(`✓ Đã tạo workspace DEMO (${ws.id}). Super Admin/Manager chuyển sang demo ở thanh trên cùng.`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
