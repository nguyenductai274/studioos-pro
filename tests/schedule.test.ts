import { test } from "node:test";
import assert from "node:assert/strict";
import { generateSlotKeys, matchSlots } from "../lib/schedule-core";
import { zonedToUtc, weekdayOfKey } from "../lib/time";

test("every 2 days from anchor", () => {
  const k = generateSlotKeys({ type: "EVERY_N_DAYS", n: 2, anchor: "2026-11-17" }, "2026-11-17", "2026-11-25");
  assert.deepEqual(k, ["2026-11-17", "2026-11-19", "2026-11-21", "2026-11-23", "2026-11-25"]);
});

test("every 2 days with window starting after anchor keeps phase", () => {
  const k = generateSlotKeys({ type: "EVERY_N_DAYS", n: 2, anchor: "2026-11-17" }, "2026-12-01", "2026-12-06");
  assert.deepEqual(k, ["2026-12-01", "2026-12-03", "2026-12-05"]);
});

test("Mon/Fri includes anchor (Thursday) then only Mon/Fri", () => {
  assert.equal(weekdayOfKey("2026-12-03"), 4); // Thứ 5
  const k = generateSlotKeys({ type: "WEEKDAYS", weekdays: [1, 5], anchor: "2026-12-03" }, "2026-12-03", "2026-12-15");
  assert.deepEqual(k, ["2026-12-03", "2026-12-04", "2026-12-07", "2026-12-11", "2026-12-14"]);
});

test("DST: 08:00 New York differs in UTC between summer and winter", () => {
  assert.equal(zonedToUtc("2026-07-01", "08:00", "America/New_York").toISOString(), "2026-07-01T12:00:00.000Z");
  assert.equal(zonedToUtc("2026-12-01", "08:00", "America/New_York").toISOString(), "2026-12-01T13:00:00.000Z");
  assert.equal(zonedToUtc("2026-12-01", "19:00", "Asia/Ho_Chi_Minh").toISOString(), "2026-12-01T12:00:00.000Z");
});

test("matching: on time, late, missed, unverified, pending", () => {
  const now = new Date("2026-12-10T05:00:00Z");
  const slots = [
    { id: "a", dayKey: "2026-12-01", scheduledAt: new Date("2026-12-01T12:00:00Z"), skipped: false },
    { id: "b", dayKey: "2026-12-03", scheduledAt: new Date("2026-12-03T12:00:00Z"), skipped: false },
    { id: "c", dayKey: "2026-12-05", scheduledAt: new Date("2026-12-05T12:00:00Z"), skipped: false },
    { id: "d", dayKey: "2026-12-12", scheduledAt: new Date("2026-12-12T12:00:00Z"), skipped: false },
  ];
  const videos = [
    { id: "v1", publishedAt: new Date("2026-12-01T13:00:00Z"), dayKey: "2026-12-01" },
    { id: "v2", publishedAt: new Date("2026-12-04T10:00:00Z"), dayKey: "2026-12-04" },
  ];
  const r = matchSlots(slots, videos, { now, lastSyncAt: new Date("2026-12-09T00:00:00Z"), todayKey: "2026-12-10" });
  assert.deepEqual(r.map((x) => x.verification), ["ON_TIME", "LATE", "MISSED", "PENDING"]);
  const r2 = matchSlots(slots, [], { now, lastSyncAt: null, todayKey: "2026-12-10" });
  assert.deepEqual(r2.map((x) => x.verification), ["UNVERIFIED", "UNVERIFIED", "UNVERIFIED", "PENDING"]);
});
