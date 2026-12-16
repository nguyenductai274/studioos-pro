import { NextResponse, type NextRequest } from "next/server";
import { stripOmitted } from "@/lib/resources";
import { assertWrite, checkChannel, filterableKeys, getDef, maskRows } from "@/lib/resource-api";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";

export const GET = handler(async (req: NextRequest, { params }: { params: Promise<{ resource: string }> }) => {
  const { resource } = await params;
  const def = getDef(resource);
  const ctx = await requireApi(def.read);
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const where: Record<string, unknown> = { workspaceId: ctx.workspace.id };
  if (def.channelField && ctx.channelScope) where.OR = [{ channelId: { in: ctx.channelScope } }, { channelId: null }];
  if (q && def.search) where.AND = [{ OR: def.search.map((f) => ({ [f]: { contains: q, mode: "insensitive" } })) }];
  const allowed = filterableKeys(def);
  for (const [k, v] of req.nextUrl.searchParams) {
    if (!k.startsWith("f_") || !v) continue;
    const key = k.slice(2);
    if (!allowed.has(key)) throw new HttpError(400, `Không thể lọc theo trường "${key}"`);
    where[key] = v === "true" ? true : v === "false" ? false : v;
  }
  const rows = await def.model().findMany({ where, orderBy: def.orderBy, include: def.include, take: 2000 });
  return NextResponse.json({ rows: maskRows(ctx, resource, stripOmitted(def, rows) as Record<string, unknown>[]) });
});

export const POST = handler(async (req: NextRequest, { params }: { params: Promise<{ resource: string }> }) => {
  const { resource } = await params;
  const def = getDef(resource);
  const ctx = await requireApi();
  assertWrite(ctx, def);
  if (!rateLimit(`w:${ctx.user.id}`, 120, 60_000)) throw new HttpError(429, "Quá nhiều thao tác, thử lại sau");
  let data = def.schema.parse(await req.json()) as Record<string, unknown>;
  checkChannel(ctx, def, data);
  if (def.beforeSave) data = await def.beforeSave(data, true);
  const row = await def.model().create({ data: { ...data, workspaceId: ctx.workspace.id } });
  await audit(ctx, `create.${resource}`, resource, row.id, undefined, await clientIp());
  return NextResponse.json({ row: stripOmitted(def, [row])[0], message: "Đã tạo" });
});
