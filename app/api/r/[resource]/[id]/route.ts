import { NextResponse, type NextRequest } from "next/server";
import { handler, HttpError, requireApi, clientIp } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { stripOmitted } from "@/lib/resources";
import { assertWrite, checkChannel, getDef } from "@/lib/resource-api";

type P = { params: Promise<{ resource: string; id: string }> };

async function load(resource: string, id: string, workspaceId: string) {
  const def = getDef(resource);
  const row = await def.model().findFirst({ where: { id, workspaceId } });
  if (!row) throw new HttpError(404, "Không tìm thấy");
  return { def, row: row as Record<string, unknown> };
}

export const PATCH = handler(async (req: NextRequest, { params }: P) => {
  const { resource, id } = await params;
  const ctx = await requireApi();
  const { def, row } = await load(resource, id, ctx.workspace.id);
  assertWrite(ctx, def);
  checkChannel(ctx, def, row);
  const schema = def.schema as unknown as { partial: () => { parse: (x: unknown) => Record<string, unknown> } };
  const raw = (await req.json()) as Record<string, unknown>;
  // Giá trị bị che bởi Stealth Mode không được ghi đè dữ liệu thật.
  for (const k of Object.keys(raw)) if (typeof raw[k] === "string" && (raw[k] as string).startsWith("•••")) delete raw[k];
  let data = schema.partial().parse(raw);
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  checkChannel(ctx, def, data);
  if (def.beforeSave) data = await def.beforeSave(data, false);
  if (resource === "user" && id === ctx.user.id && (data.role && data.role !== ctx.role || data.active === false)) throw new HttpError(400, "Không thể tự hạ quyền/khóa chính mình");
  const updated = await def.model().update({ where: { id }, data });
  await audit(ctx, `update.${resource}`, resource, id, { fields: Object.keys(data).filter((k) => k !== "passwordHash") }, await clientIp());
  return NextResponse.json({ row: stripOmitted(def, [updated])[0], message: "Đã lưu" });
});

export const DELETE = handler(async (_req: NextRequest, { params }: P) => {
  const { resource, id } = await params;
  const ctx = await requireApi();
  const { def, row } = await load(resource, id, ctx.workspace.id);
  assertWrite(ctx, def);
  checkChannel(ctx, def, row);
  if (resource === "user" && id === ctx.user.id) throw new HttpError(400, "Không thể xóa chính mình");
  await def.model().delete({ where: { id } });
  await audit(ctx, `delete.${resource}`, resource, id, undefined, await clientIp());
  return NextResponse.json({ message: "Đã xóa" });
});
