import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "crypto";
process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");

import { toCsv } from "../lib/csv";
import { seoScore } from "../lib/seo";
import { yppProgress, tierMet } from "../lib/ypp";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { median, velocityPerHour, viewsPerDay } from "../lib/competitors";
import { money, pct } from "../lib/format";

test("CSV: BOM, escaping, chống formula injection, giữ số âm", () => {
  const s = toCsv([{ a: '=HYPERLINK("x")', b: "x,y", c: -5, d: "@cmd" }]);
  assert.ok(s.startsWith("﻿"));
  assert.match(s, /"'=HYPERLINK\(""x""\)"/);
  assert.match(s, /"x,y"/);
  assert.match(s, /,-5,/);
  assert.match(s, /'@cmd/);
});

test("SEO score là heuristic nội bộ, có giới hạn 0–100", () => {
  const r = seoScore("What If the Ocean Disappeared Overnight? Deep Sea Explained", "ocean", "ocean ".repeat(50) + "\n00:00 intro", "ocean,deep sea");
  assert.ok(r.score > 60 && r.score <= 100);
  assert.equal(seoScore("", "").score, 0);
});

test("YPP: thiếu dữ liệu → null, không tự suy ra; đạt khi subs VÀ (giờ HOẶC shorts)", () => {
  const none = yppProgress({ subscribers: null, subscribersSource: "", publicWatchHours: null, shortsViews90d: null, publicUploads90d: null, subsPerDay: null }, DEFAULT_SETTINGS.ypp);
  assert.equal(tierMet(none.full), null);
  const ok = yppProgress({ subscribers: 1200, subscribersSource: "x", publicWatchHours: 4100, shortsViews90d: null, publicUploads90d: 10, subsPerDay: 5 }, DEFAULT_SETTINGS.ypp);
  assert.equal(tierMet(ok.full), true);
  const subsOnly = yppProgress({ subscribers: 1200, subscribersSource: "x", publicWatchHours: 100, shortsViews90d: 1000, publicUploads90d: 10, subsPerDay: 5 }, DEFAULT_SETTINGS.ypp);
  assert.equal(tierMet(subsOnly.full), false);
  const eta = yppProgress({ subscribers: 900, subscribersSource: "x", publicWatchHours: null, shortsViews90d: null, publicUploads90d: null, subsPerDay: 10 }, DEFAULT_SETTINGS.ypp);
  assert.equal(eta.full.find((t) => t.key === "subs")?.etaDays, 10);
});

test("Đối thủ: views/ngày, tốc độ chỉ khi có 2 snapshot, trung vị", () => {
  const now = new Date("2026-12-16T00:00:00Z");
  assert.equal(viewsPerDay({ viewCount: 1000, publishedAt: new Date("2026-12-06T00:00:00Z"), statsAt: now }), 100);
  assert.equal(velocityPerHour({ viewCount: 1000, prevViewCount: null, statsAt: now, prevViewAt: null }), null);
  assert.equal(velocityPerHour({ viewCount: 1200, prevViewCount: 1000, statsAt: now, prevViewAt: new Date(now.getTime() - 2 * 3600000) }), 100);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([]), null);
});

test("Định dạng tiền & phần trăm", () => {
  assert.equal(money(-20), "-$20");
  assert.equal(money(1234.5), "$1,234.5");
  assert.equal(pct(null), "N/A");
});

test("Mã hóa token AES-256-GCM: round-trip, IV ngẫu nhiên, phát hiện sửa đổi", async () => {
  const { encrypt, decrypt } = await import("../lib/crypto");
  const a = encrypt("refresh-token-123"), b = encrypt("refresh-token-123");
  assert.notEqual(a, b);
  assert.equal(decrypt(a), "refresh-token-123");
  const parts = a.split("."); parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "BB" : "AA");
  assert.throws(() => decrypt(parts.join(".")));
});

test("Parse Channel ID / handle từ URL", async () => {
  const { parseChannelInput, parseIsoDuration } = await import("../lib/youtube");
  assert.deepEqual(parseChannelInput("https://www.youtube.com/channel/UCWfxpYBkUJemlGEe9CQ03TQ"), { id: "UCWfxpYBkUJemlGEe9CQ03TQ" });
  assert.deepEqual(parseChannelInput("https://youtube.com/@OctoLabYT/videos"), { handle: "@OctoLabYT" });
  assert.equal(parseIsoDuration("PT1H2M3S"), 3723);
  assert.equal(parseIsoDuration("PT59S"), 59);
});
