import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { env, integrationStatus } from "@/lib/env";
import { oauthRedirectUri, OAUTH_SCOPES } from "@/lib/youtube";
import { loadChannels } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { AI_MODEL } from "@/lib/ai";
import { fmt, pacificDateKey } from "@/lib/time";
import { num } from "@/lib/format";
import { Badge, Card, ChannelDot, PageHeader, Progress, SectionTitle, Table, Td, Th } from "@/components/ui";
import { ActionButton, CopyButton } from "@/components/client";

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const st = integrationStatus();
  const settings = await getSettings(ctx.workspace.id);
  const channels = await loadChannels(ctx);
  const quotas = await prisma.apiQuota.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { date: "desc" }, take: 30 });
  const today = pacificDateKey();
  const ytToday = quotas.find((q) => q.date === today && q.api === "YT_DATA")?.units ?? 0;
  const canOAuth = ctx.can("oauth.manage") && !ctx.workspace.isDemo;
  const items: [string, boolean, string, string][] = [
    ["Google OAuth (GOOGLE_CLIENT_ID / SECRET)", st.googleOAuth, "Kết nối kênh để lấy Analytics (watch time, doanh thu ước tính, traffic), bình luận, trả lời bình luận", "Google Cloud Console → APIs & Services → Credentials → OAuth client (Web)"],
    ["YouTube Data API key (YOUTUBE_API_KEY)", st.youtubeApiKey, "Thống kê công khai kênh/video, đối thủ, xu hướng", "Google Cloud Console → Credentials → API key (giới hạn cho YouTube Data API v3)"],
    ["Mã hóa token (TOKEN_ENCRYPTION_KEY)", st.tokenKey, "Bắt buộc để lưu refresh token OAuth (AES-256-GCM)", "openssl rand -base64 32"],
    [`Anthropic API (ANTHROPIC_API_KEY) · ${AI_MODEL}`, st.anthropic, "Chạy AI trực tiếp trong Xưởng sản xuất, AI Command Center, bình luận. Gói Claude Max/Pro KHÔNG bao gồm API key.", "console.anthropic.com → API Keys"],
    ["Telegram (TELEGRAM_BOT_TOKEN / CHAT_ID)", st.telegram, "Gửi báo cáo/cảnh báo tự động", "@BotFather"],
    ["Email SMTP (SMTP_HOST / FROM / NOTIFY_EMAIL_TO)", st.email, "Gửi báo cáo/cảnh báo qua email", "Nhà cung cấp SMTP của bạn"],
  ];
  return (
    <div>
      <PageHeader title="API & OAuth" subtitle="Khóa API chỉ đọc từ biến môi trường phía server (.env) — không nhập trên giao diện, không gửi ra trình duyệt. Ứng dụng không bao giờ yêu cầu mật khẩu hay cookie tài khoản Google." />
      {sp.oauth && <Card className={`mb-4 text-sm ${sp.oauth === "ok" ? "text-green-500" : "text-red-500"}`}>{sp.msg}</Card>}
      <Table><thead><tr><Th>Tích hợp</Th><Th>Trạng thái</Th><Th>Dùng cho</Th><Th>Lấy ở đâu</Th></tr></thead>
        <tbody>{items.map(([n, ok, use, where]) => <tr key={n}><Td className="font-medium">{n}</Td><Td>{ok ? <Badge tone="green">Đã cấu hình</Badge> : <Badge tone="yellow">Chưa cấu hình</Badge>}</Td><Td className="text-xs">{use}</Td><Td className="text-xs text-muted">{where}</Td></tr>)}</tbody></Table>
      <Card className="mt-3 text-xs">
        <div className="flex flex-wrap items-center gap-2"><b>Redirect URI cần đăng ký trong OAuth client:</b><code className="rounded bg-panel2 px-2 py-0.5">{oauthRedirectUri()}</code><CopyButton text={oauthRedirectUri()} /></div>
        <div className="mt-1 text-muted">Scopes yêu cầu: {OAUTH_SCOPES.map((s) => s.split("/").pop()).join(", ")}. Khi ứng dụng OAuth ở chế độ “Testing”, thêm email quản lý kênh vào Test users. Mỗi kênh/brand account kết nối riêng; hệ thống từ chối lưu token nếu Channel ID không khớp.</div>
      </Card>

      <SectionTitle>Kết nối từng kênh</SectionTitle>
      <Table><thead><tr><Th>Kênh</Th><Th>Trạng thái</Th><Th>Đã xác minh</Th><Th>Kết nối lúc</Th><Th>Lỗi gần nhất</Th><Th></Th></tr></thead>
        <tbody>{channels.map((c) => { const cr = c.raw.credential; return (
          <tr key={c.id}>
            <Td><span className="flex items-center gap-2"><ChannelDot code={c.code} color={c.color} avatar={c.avatarUrl} size={22} />{c.displayName}</span></Td>
            <Td>{cr ? <Badge tone={cr.status === "CONNECTED" ? "green" : cr.status === "REVOKED" ? "gray" : "red"}>{cr.status}</Badge> : <Badge>Chưa kết nối</Badge>}</Td>
            <Td className="font-mono text-xs">{cr?.verifiedChannelId ? (ctx.stealth ? "✓ (ẩn)" : `✓ ${cr.verifiedChannelId}`) : "—"}</Td>
            <Td className="text-xs">{cr ? fmt(cr.connectedAt, settings.displayTimezone) : "—"}</Td>
            <Td className="max-w-xs truncate text-xs text-red-500" title={cr?.lastError ?? ""}>{cr?.lastError}</Td>
            <Td className="whitespace-nowrap text-right">{canOAuth && st.googleOAuth && st.tokenKey && <a className="mr-2 rounded-md border border-line px-2 py-1 text-xs hover:bg-panel2" href={`/api/oauth/google/start?channelId=${c.id}`}>{cr && cr.status !== "REVOKED" ? "Kết nối lại" : "Kết nối OAuth"}</a>}
              {canOAuth && cr && cr.status !== "REVOKED" && <ActionButton url="/api/oauth/google/revoke" body={{ channelId: c.id }} className="text-xs" confirm={`Thu hồi kết nối OAuth của kênh #${c.code}? Token sẽ bị xóa.`}>Thu hồi</ActionButton>}</Td>
          </tr>); })}</tbody></Table>

      <SectionTitle>Quota & sử dụng API</SectionTitle>
      <Card>
        <div className="mb-1 flex justify-between text-sm"><span>YouTube Data API hôm nay ({today}, giờ Pacific)</span><span className="font-mono">{num(ytToday)} / {num(env.ytDailyQuota)} units</span></div>
        <Progress value={(ytToday / env.ytDailyQuota) * 100} />
        <div className="mt-1 text-[11px] text-muted">Giới hạn nội bộ YOUTUBE_DAILY_QUOTA (mặc định 10.000 = quota mặc định của một Google Cloud project). search.list = 100 units, comments.insert = 50, phần lớn lệnh đọc = 1. Dữ liệu được cache trong DB; tự retry có backoff khi lỗi tạm thời.</div>
        <Table className="mt-3"><thead><tr><Th>Ngày (PT)</Th><Th>API</Th><Th className="text-right">Units</Th><Th className="text-right">Lượt gọi</Th><Th className="text-right">Lỗi</Th></tr></thead>
          <tbody>{quotas.length ? quotas.map((q) => <tr key={q.id}><Td className="font-mono text-xs">{q.date}</Td><Td>{q.api}</Td><Td className="text-right font-mono">{num(q.units)}</Td><Td className="text-right font-mono">{num(q.calls)}</Td><Td className="text-right font-mono">{num(q.errors)}</Td></tr>) : <tr><Td colSpan={5} className="text-center text-muted">Chưa có lượt gọi API nào.</Td></tr>}</tbody></Table>
      </Card>
    </div>
  );
}
