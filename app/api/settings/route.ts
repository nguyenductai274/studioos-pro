import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { getSettings, setSetting } from "@/lib/settings";
import { SETTING_SCHEMAS, type SettingKey } from "@/lib/settings-schema";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  const ctx = await requireApi();
  return NextResponse.json({ settings: await getSettings(ctx.workspace.id) });
});

// PATCH { key: value, ... } — mỗi khóa được validate riêng; khóa lạ bị từ chối.
export const PATCH = handler(async (req: NextRequest) => {
  const body = z.record(z.unknown()).parse(await req.json());
  const keys = Object.keys(body);
  const ctx = await requireApi(keys.every((k) => k === "fxUsdVnd") ? "revenue.manage" : "settings.manage");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo chỉ đọc");
  const parsed: Partial<Record<SettingKey, unknown>> = {};
  for (const k of keys) {
    if (!(k in SETTING_SCHEMAS)) throw new HttpError(400, `Khóa cài đặt không hợp lệ: ${k}`);
    parsed[k as SettingKey] = SETTING_SCHEMAS[k as SettingKey].parse(body[k]);
  }
  for (const [k, v] of Object.entries(parsed)) await setSetting(ctx.workspace.id, k as SettingKey, v);
  if ("fxUsdVnd" in parsed) await setSetting(ctx.workspace.id, "fxUpdatedAt", new Date().toISOString());
  await audit(ctx, "settings.update", "Setting", keys.join(","), parsed, await clientIp());
  return NextResponse.json({ message: "Đã lưu cài đặt" });
});
