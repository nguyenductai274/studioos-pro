import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Đánh dấu đã đọc: { id } hoặc { all: true }
export const PATCH = handler(async (req: NextRequest) => {
  const ctx = await requireApi();
  const b = z.object({ id: z.string().optional(), all: z.boolean().optional() }).parse(await req.json());
  const r = await prisma.notification.updateMany({ where: { workspaceId: ctx.workspace.id, read: false, ...(b.all ? {} : { id: b.id ?? "__none__" }) }, data: { read: true } });
  return NextResponse.json({ message: `Đã đánh dấu ${r.count} thông báo là đã đọc` });
});
