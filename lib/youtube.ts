// Client tối giản cho YouTube Data API v3, YouTube Analytics API v2 và Google OAuth 2.0 (REST, không SDK).
// Tài liệu: https://developers.google.com/youtube/v3/docs , https://developers.google.com/youtube/analytics/reference/reports/query
import { prisma } from "./db";
import { env } from "./env";
import { decrypt, encrypt } from "./crypto";
import { pacificDateKey } from "./time";

const DATA = "https://www.googleapis.com/youtube/v3";
const ANALYTICS = "https://youtubeanalytics.googleapis.com/v2/reports";
export const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE = "https://oauth2.googleapis.com/revoke";

export const OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
  "https://www.googleapis.com/auth/youtube.force-ssl", // cần cho trả lời bình luận
];

/** Chi phí quota tham khảo (units) theo tài liệu YouTube Data API */
const COST: Record<string, number> = { channels: 1, playlistItems: 1, videos: 1, commentThreads: 1, search: 100, "comments.insert": 50 };

export class QuotaExceeded extends Error {}

async function trackQuota(workspaceId: string, api: string, units: number, error = false) {
  const date = pacificDateKey();
  await prisma.apiQuota.upsert({
    where: { workspaceId_date_api: { workspaceId, date, api } },
    create: { workspaceId, date, api, units, calls: 1, errors: error ? 1 : 0 },
    update: { units: { increment: units }, calls: { increment: 1 }, errors: { increment: error ? 1 : 0 } },
  });
}

export async function quotaUsedToday(workspaceId: string) {
  const r = await prisma.apiQuota.findUnique({ where: { workspaceId_date_api: { workspaceId, date: pacificDateKey(), api: "YT_DATA" } } });
  return r?.units ?? 0;
}

type Auth = { apiKey?: string; accessToken?: string };

async function fetchRetry(url: string, init: RequestInit, retries = 3): Promise<Response> {
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
      if ((r.status === 429 || r.status >= 500) && i < retries) {
        await new Promise((res) => setTimeout(res, 500 * 2 ** i));
        continue;
      }
      return r;
    } catch (e) {
      last = e;
      if (i < retries) await new Promise((res) => setTimeout(res, 500 * 2 ** i));
    }
  }
  throw last instanceof Error ? last : new Error("Network error");
}

export async function ytData<T = unknown>(workspaceId: string, resource: string, params: Record<string, string>, auth: Auth, method = "GET", body?: unknown): Promise<T> {
  const cost = COST[method === "POST" ? `${resource}.insert` : resource] ?? 1;
  const used = await quotaUsedToday(workspaceId);
  if (used + cost > env.ytDailyQuota) throw new QuotaExceeded(`Đã chạm giới hạn quota nội bộ (${used}/${env.ytDailyQuota} units hôm nay theo giờ PT)`);
  const qs = new URLSearchParams(params);
  if (auth.apiKey && !auth.accessToken) qs.set("key", auth.apiKey);
  const r = await fetchRetry(`${DATA}/${resource}?${qs}`, {
    method,
    headers: { ...(auth.accessToken ? { Authorization: `Bearer ${auth.accessToken}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  await trackQuota(workspaceId, "YT_DATA", cost, !r.ok);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`YouTube Data API ${resource}: ${r.status} ${(j as { error?: { message?: string } }).error?.message ?? ""}`);
  return j as T;
}

export async function ytAnalytics(workspaceId: string, accessToken: string, params: Record<string, string>) {
  const r = await fetchRetry(`${ANALYTICS}?${new URLSearchParams({ ids: "channel==MINE", ...params })}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  await trackQuota(workspaceId, "YT_ANALYTICS", 1, !r.ok);
  const j = (await r.json().catch(() => ({}))) as { columnHeaders?: { name: string }[]; rows?: (string | number)[][]; error?: { message?: string } };
  if (!r.ok) throw new Error(`YouTube Analytics API: ${r.status} ${j.error?.message ?? ""}`);
  const cols = (j.columnHeaders ?? []).map((c) => c.name);
  return (j.rows ?? []).map((row) => Object.fromEntries(cols.map((c, i) => [c, row[i]])));
}

// ---------------- OAuth ----------------
export function oauthRedirectUri() {
  return `${env.appUrl.replace(/\/$/, "")}/api/oauth/google/callback`;
}

export function buildAuthUrl(state: string) {
  const p = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: oauthRedirectUri(),
    response_type: "code",
    scope: OAUTH_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state,
  });
  return `${GOOGLE_AUTH}?${p}`;
}

export async function exchangeCode(code: string) {
  const r = await fetchRetry(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.googleClientId, client_secret: env.googleClientSecret, redirect_uri: oauthRedirectUri(), grant_type: "authorization_code" }),
  }, 1);
  const j = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`OAuth token exchange failed: ${j.error ?? r.status} ${j.error_description ?? ""}`);
  return j;
}

/** Lấy access token hợp lệ cho kênh; tự refresh và đánh dấu EXPIRED/REVOKED khi lỗi. */
export async function getAccessToken(channelId: string): Promise<string | null> {
  const cred = await prisma.channelCredential.findUnique({ where: { channelId } });
  if (!cred || cred.status === "REVOKED" || !cred.refreshTokenEnc) return null;
  if (cred.accessTokenEnc && cred.expiresAt && cred.expiresAt.getTime() > Date.now() + 60_000) return decrypt(cred.accessTokenEnc);
  const r = await fetchRetry(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.googleClientId, client_secret: env.googleClientSecret, refresh_token: decrypt(cred.refreshTokenEnc), grant_type: "refresh_token" }),
  }, 1);
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) {
    const revoked = j.error === "invalid_grant";
    await prisma.channelCredential.update({ where: { channelId }, data: { status: revoked ? "REVOKED" : "ERROR", lastError: `Refresh token: ${j.error ?? r.status}` } });
    return null;
  }
  await prisma.channelCredential.update({
    where: { channelId },
    data: { accessTokenEnc: encrypt(j.access_token), expiresAt: new Date(Date.now() + (j.expires_in ?? 3600) * 1000), status: "CONNECTED", lastError: null },
  });
  return j.access_token;
}

export async function revokeCredential(channelId: string) {
  const cred = await prisma.channelCredential.findUnique({ where: { channelId } });
  if (!cred) return;
  const tok = cred.refreshTokenEnc ? decrypt(cred.refreshTokenEnc) : cred.accessTokenEnc ? decrypt(cred.accessTokenEnc) : null;
  if (tok) {
    await fetch(GOOGLE_REVOKE, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: tok }) }).catch(() => null);
  }
  await prisma.channelCredential.update({ where: { channelId }, data: { status: "REVOKED", accessTokenEnc: null, refreshTokenEnc: null, lastError: "Đã thu hồi bởi người dùng" } });
}

// ---------------- helpers ----------------
export function parseIsoDuration(iso?: string | null): number | null {
  if (!iso) return null;
  const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  return (Number(m[1] ?? 0) * 86400) + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

/** Trích Channel ID / handle từ URL hoặc chuỗi người dùng nhập */
export function parseChannelInput(input: string): { id?: string; handle?: string } {
  const s = input.trim();
  const idm = s.match(/(UC[\w-]{22})/);
  if (idm) return { id: idm[1] };
  const hm = s.match(/@([\w.\-·]+)/);
  if (hm) return { handle: "@" + hm[1] };
  return {};
}

export async function authFor(channelId: string | null): Promise<Auth | null> {
  if (channelId) {
    const t = await getAccessToken(channelId);
    if (t) return { accessToken: t };
  }
  if (env.youtubeApiKey) return { apiKey: env.youtubeApiKey };
  return null;
}
