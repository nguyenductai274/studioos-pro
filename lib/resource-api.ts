import { RESOURCES, type ResourceDef } from "./resources";
import { HttpError, type Ctx } from "./auth";

export function getDef(name: string): ResourceDef {
  const def = RESOURCES[name];
  if (!def) throw new HttpError(404, "Resource không tồn tại");
  return def;
}

export function assertWrite(ctx: Ctx, def: ResourceDef) {
  if (ctx.workspace.isDemo && !ctx.can("channels.manage")) throw new HttpError(403, "Demo chỉ đọc");
  if (def.write === "any_editor" ? !ctx.can("content.edit") : !ctx.can(def.write)) throw new HttpError(403, "Không đủ quyền ghi");
}

export function checkChannel(ctx: Ctx, def: ResourceDef, data: Record<string, unknown>) {
  if (def.channelField && ctx.channelScope && data.channelId && !ctx.channelScope.includes(String(data.channelId))) throw new HttpError(403, "Không có quyền với kênh này");
}


const NEVER_FILTER = new Set(["workspaceId", "password", "passwordHash", "id"]);

/** Chỉ cho phép lọc theo các trường có trong schema whitelist (không bao giờ theo workspaceId). */
export function filterableKeys(def: ResourceDef): Set<string> {
  let s: unknown = def.schema;
  for (let i = 0; i < 5 && s; i++) {
    const anyS = s as { shape?: Record<string, unknown>; _def?: { schema?: unknown; innerType?: unknown } };
    if (anyS.shape) return new Set(Object.keys(anyS.shape).filter((k) => !NEVER_FILTER.has(k)));
    s = anyS._def?.schema ?? anyS._def?.innerType;
  }
  return new Set(["channelId"]);
}

type MaskableChannel = { id: string; code: string; name?: string; handle?: string | null; avatarUrl?: string | null; youtubeChannelId?: string };

/** Che thông tin nhận diện kênh (và số tiền nếu cấu hình) khi bật Stealth Mode — áp dụng ngay ở API, không chỉ ở giao diện. */
export function maskRows(ctx: Ctx, resource: string, rows: Record<string, unknown>[]) {
  if (!ctx.stealth) return rows;
  return rows.map((r) => {
    const o: Record<string, unknown> = { ...r };
    const ch = o.channel as MaskableChannel | null | undefined;
    if (ch) o.channel = { id: ch.id, code: ch.code, name: `Channel #${ch.code}`, handle: null, avatarUrl: null, youtubeChannelId: "UC••••••" };
    if (ctx.stealthRevenue && (resource === "revenue" || resource === "expense")) o.amount = null;
    if (resource === "competitor") { o.youtubeChannelId = o.youtubeChannelId ? "UC••••••" : null; }
    if (resource === "user" && typeof o.email === "string") o.email = "•••@" + (o.email.split("@")[1] ?? "•••");
    return o;
  });
}
