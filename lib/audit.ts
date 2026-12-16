import { prisma } from "./db";
import type { Ctx } from "./auth";

export async function audit(ctx: Ctx | null, action: string, entity?: string, entityId?: string, meta?: unknown, ip?: string) {
  try {
    await prisma.auditLog.create({
      data: {
        workspaceId: ctx?.workspace.id,
        userId: ctx?.user.id,
        userEmail: ctx?.user.email,
        action,
        entity,
        entityId,
        meta: meta === undefined ? undefined : JSON.parse(JSON.stringify(meta)),
        ip,
      },
    });
  } catch (e) {
    console.error("audit failed", e);
  }
}
