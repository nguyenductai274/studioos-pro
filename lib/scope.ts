import type { Ctx } from "./auth";

/** Điều kiện Prisma cho kênh trong workspace + phạm vi phân công. Phạm vi đặt trong AND để không bị ghi đè. */
export function channelWhere(ctx: Pick<Ctx, "workspace" | "channelScope">, extra: Record<string, unknown> = {}) {
  return { ...extra, workspaceId: ctx.workspace.id, ...(ctx.channelScope ? { AND: [{ id: { in: ctx.channelScope } }] } : {}) };
}
