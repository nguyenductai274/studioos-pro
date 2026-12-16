import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit("login:" + ip, 10, 15 * 60_000)) return NextResponse.json({ error: "Thử quá nhiều lần. Đợi 15 phút." }, { status: 429 });
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1).max(200) }).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  const ok = user?.passwordHash && user.active && (await bcrypt.compare(parsed.data.password, user.passwordHash));
  if (!ok || !user) {
    await audit(null, "auth.login_failed", "User", undefined, { email: parsed.data.email }, ip);
    return NextResponse.json({ error: "Email hoặc mật khẩu không đúng" }, { status: 401 });
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.auditLog.create({ data: { workspaceId: user.workspaceId, userId: user.id, userEmail: user.email, action: "auth.login", ip } });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession({ uid: user.id, ws: user.workspaceId }), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.APP_URL?.startsWith("https"), path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
