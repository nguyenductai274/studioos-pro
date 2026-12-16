import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "crypto";
import { handler, HttpError, requireApi, assertChannelAccess } from "@/lib/auth";
import { integrationStatus } from "@/lib/env";
import { signState } from "@/lib/session";
import { buildAuthUrl } from "@/lib/youtube";

// Bắt đầu OAuth cho MỘT kênh. Người dùng đăng nhập trên trang Google — ứng dụng không bao giờ nhận mật khẩu/cookie Google.
export const GET = handler(async (req: NextRequest) => {
  const ctx = await requireApi("oauth.manage");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo không kết nối OAuth");
  if (!integrationStatus().googleOAuth) throw new HttpError(400, "Chưa cấu hình GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET");
  if (!integrationStatus().tokenKey) throw new HttpError(400, "Chưa cấu hình TOKEN_ENCRYPTION_KEY — không thể lưu token an toàn");
  const channelId = req.nextUrl.searchParams.get("channelId") ?? "";
  const ch = await assertChannelAccess(ctx, channelId);
  const nonce = randomBytes(16).toString("hex");
  const state = await signState({ cid: ch.id, uid: ctx.user.id, ws: ctx.workspace.id, n: nonce });
  const res = NextResponse.redirect(buildAuthUrl(state));
  res.cookies.set("sos_oauth_nonce", nonce, { httpOnly: true, sameSite: "lax", path: "/api/oauth", maxAge: 900, secure: req.nextUrl.protocol === "https:" });
  return res;
});
