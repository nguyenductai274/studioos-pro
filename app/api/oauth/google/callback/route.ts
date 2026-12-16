import { NextResponse, type NextRequest } from "next/server";
import { getCtx, clientIp } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { verifyState } from "@/lib/session";
import { encrypt } from "@/lib/crypto";
import { env } from "@/lib/env";
import { exchangeCode, ytData } from "@/lib/youtube";
import { audit } from "@/lib/audit";

const back = (q: Record<string, string>) => NextResponse.redirect(`${env.appUrl.replace(/\/$/, "")}/integrations?${new URLSearchParams(q)}`);

// Nhận code từ Google, XÁC MINH Channel ID trả về khớp kênh đã chọn, rồi mới lưu token (mã hóa AES-256-GCM).
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ctx = await getCtx();
  if (!ctx) return NextResponse.redirect(`${env.appUrl}/login`);
  if (sp.get("error")) return back({ oauth: "error", msg: `Google trả lỗi: ${sp.get("error")}` });
  let st: Record<string, string>;
  try { st = await verifyState(sp.get("state") ?? ""); } catch { return back({ oauth: "error", msg: "State không hợp lệ hoặc đã hết hạn (15 phút)" }); }
  const nonce = req.cookies.get("sos_oauth_nonce")?.value;
  if (!nonce || nonce !== st.n || st.uid !== ctx.user.id || st.ws !== ctx.workspace.id || !ctx.can("oauth.manage")) return back({ oauth: "error", msg: "Phiên OAuth không khớp người dùng — thử lại" });
  const ch = await prisma.channel.findFirst({ where: { id: st.cid, workspaceId: ctx.workspace.id } });
  if (!ch) return back({ oauth: "error", msg: "Kênh không tồn tại" });
  try {
    const tok = await exchangeCode(sp.get("code") ?? "");
    const me = await ytData<{ items?: { id: string; snippet: { title: string } }[] }>(ctx.workspace.id, "channels", { part: "snippet", mine: "true" }, { accessToken: tok.access_token! });
    const got = me.items?.[0];
    if (!got) throw new Error("Tài khoản Google đã chọn không có kênh YouTube");
    if (got.id !== ch.youtubeChannelId) {
      await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: tok.refresh_token ?? tok.access_token! }) }).catch(() => null);
      await audit(ctx, "oauth.mismatch", "Channel", ch.id, { expected: ch.youtubeChannelId, got: got.id }, await clientIp());
      return back({ oauth: "error", msg: `Sai kênh: bạn đã chọn "${got.snippet.title}" (${got.id}) nhưng kênh #${ch.code} có ID ${ch.youtubeChannelId}. Không lưu token. Hãy chọn đúng kênh/brand account.` });
    }
    if (!tok.refresh_token) throw new Error("Google không trả refresh token — vào myaccount.google.com/permissions gỡ quyền ứng dụng rồi kết nối lại");
    const data = { googleAccountHint: got.snippet.title, scopes: tok.scope ?? "", accessTokenEnc: encrypt(tok.access_token!), refreshTokenEnc: encrypt(tok.refresh_token), expiresAt: new Date(Date.now() + (tok.expires_in ?? 3600) * 1000), status: "CONNECTED" as const, verifiedChannelId: got.id, lastError: null, connectedAt: new Date() };
    await prisma.channelCredential.upsert({ where: { channelId: ch.id }, create: { channelId: ch.id, ...data }, update: data });
    await audit(ctx, "oauth.connect", "Channel", ch.id, { scopes: tok.scope }, await clientIp());
    const res = back({ oauth: "ok", msg: `Đã kết nối và xác minh kênh #${ch.code} (${got.snippet.title})` });
    res.cookies.delete("sos_oauth_nonce");
    return res;
  } catch (e) {
    return back({ oauth: "error", msg: (e as Error).message.slice(0, 300) });
  }
}
