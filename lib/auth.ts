import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role, User, Workspace } from "@prisma/client";
import { prisma } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";
import { can, isChannelScoped, type Permission } from "./rbac";

export type Ctx = {
  user: User;
  workspace: Workspace;
  role: Role;
  stealth: boolean;
  stealthRevenue: boolean;
  lang: "vi" | "en";
  /** null = toàn quyền mọi kênh trong workspace */
  channelScope: string[] | null;
  can: (p: Permission) => boolean;
};

export async function getCtx(): Promise<Ctx | null> {
  const jar = await cookies();
  const s = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const user = await prisma.user.findUnique({ where: { id: s.uid } });
  if (!user || !user.active) return null;
  // Workspace hiện hành: workspace của user, hoặc workspace demo (chỉ Super Admin/Manager được chuyển)
  let workspace = await prisma.workspace.findUnique({ where: { id: s.ws } });
  if (!workspace || (workspace.id !== user.workspaceId && !(workspace.isDemo && can(user.role, "channels.manage")))) {
    workspace = await prisma.workspace.findUnique({ where: { id: user.workspaceId } });
  }
  if (!workspace) return null;
  let channelScope: string[] | null = null;
  if (isChannelScoped(user.role) && !workspace.isDemo) {
    const a = await prisma.channelAssignment.findMany({ where: { userId: user.id }, select: { channelId: true } });
    channelScope = a.map((x) => x.channelId);
  }
  const stealth = jar.get("sos_stealth")?.value === "1";
  return {
    user,
    workspace,
    role: user.role,
    stealth,
    stealthRevenue: stealth && jar.get("sos_stealth_rev")?.value !== "0",
    lang: jar.get("sos_lang")?.value === "en" ? "en" : "vi",
    channelScope,
    can: (p) => can(user.role, p),
  };
}

export async function requirePage(perm?: Permission): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  if (perm && !ctx.can(perm)) redirect("/?denied=" + perm);
  return ctx;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireApi(perm?: Permission): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new HttpError(401, "Chưa đăng nhập");
  if (perm && !ctx.can(perm)) throw new HttpError(403, "Không đủ quyền: " + perm);
  return ctx;
}

/** Bộ lọc Prisma cho kênh mà người dùng được phép xem */
export { channelWhere } from "./scope";
import { channelWhere } from "./scope";

export async function assertChannelAccess(ctx: Ctx, channelId: string) {
  const ch = await prisma.channel.findFirst({ where: channelWhere(ctx, { id: channelId }) });
  if (!ch) throw new HttpError(404, "Không tìm thấy kênh hoặc không có quyền");
  return ch;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local";
}

export function apiError(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  if (e && typeof e === "object" && "issues" in e) return NextResponse.json({ error: "Dữ liệu không hợp lệ", issues: (e as { issues: unknown }).issues }, { status: 400 });
  console.error(e);
  const msg = e instanceof Error ? e.message : "Lỗi không xác định";
  return NextResponse.json({ error: msg }, { status: 500 });
}

/** Bọc handler API: xử lý lỗi thống nhất */
export function handler<T extends unknown[]>(fn: (...args: T) => Promise<Response>) {
  return async (...args: T) => {
    try {
      return await fn(...args);
    } catch (e) {
      return apiError(e);
    }
  };
}
