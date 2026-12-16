// Worker nền: chạy các automation đã BẬT theo cron (múi giờ hiển thị của workspace).
// Chạy: npm run worker  (cần cùng DATABASE_URL và biến môi trường với web app)
import "dotenv/config";
import cron, { type ScheduledTask } from "node-cron";
import { prisma } from "../lib/db";
import { runAutomation } from "../lib/automations";
import { getSettings } from "../lib/settings";

const tasks = new Map<string, { sig: string; task: ScheduledTask }>();

async function reload() {
  const autos = await prisma.automation.findMany({ where: { enabled: true, workspace: { isDemo: false } } });
  const seen = new Set<string>();
  for (const a of autos) {
    if (!cron.validate(a.cron)) { console.warn(`[worker] cron không hợp lệ cho ${a.key}: ${a.cron}`); continue; }
    const tz = (await getSettings(a.workspaceId)).displayTimezone;
    const sig = `${a.cron}|${tz}`;
    seen.add(a.id);
    const ex = tasks.get(a.id);
    if (ex?.sig === sig) continue;
    if (ex) await ex.task.destroy();
    const task = cron.schedule(a.cron, async () => {
      const r = await runAutomation(a.id, { trigger: "cron" }).catch((e) => ({ ok: false, message: (e as Error).message }));
      console.log(`[worker] ${new Date().toISOString()} ${a.key}: ${r.ok ? "OK" : "FAILED"} — ${r.message}`);
    }, { timezone: tz, name: a.key, noOverlap: true });
    tasks.set(a.id, { sig, task });
    console.log(`[worker] lên lịch ${a.key} "${a.cron}" (${tz}) · lần tới: ${task.getNextRun()?.toISOString()}`);
  }
  for (const [id, t] of tasks) if (!seen.has(id)) { await t.task.destroy(); tasks.delete(id); console.log(`[worker] gỡ ${t.task.name}`); }
}

async function main() {
  console.log("[worker] StudioOS worker khởi động");
  await reload();
  setInterval(() => reload().catch((e) => console.error("[worker] reload lỗi", e)), 60_000);
}

process.on("SIGTERM", async () => { await cron.shutdown?.(); await prisma.$disconnect(); process.exit(0); });
main().catch((e) => { console.error(e); process.exit(1); });
