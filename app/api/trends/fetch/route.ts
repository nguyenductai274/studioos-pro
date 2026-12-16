import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, HttpError, requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { authFor, ytData } from "@/lib/youtube";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";

type Vid = { id: string | { videoId?: string }; snippet: { title: string; channelTitle: string; publishedAt: string }; statistics?: { viewCount?: string } };

// Lấy xu hướng thật từ YouTube Data API: search (100 units) hoặc mostPopular theo quốc gia (1 unit).
export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("content.edit");
  if (ctx.workspace.isDemo) throw new HttpError(403, "Demo không gọi YouTube API");
  if (!rateLimit(`trend:${ctx.workspace.id}`, 20, 60 * 60_000)) throw new HttpError(429, "Giới hạn 20 lần/giờ để tiết kiệm quota");
  const b = z.object({ mode: z.enum(["search", "popular"]), q: z.string().trim().max(200).optional(), region: z.string().regex(/^[A-Z]{2}$/).default("US"), days: z.coerce.number().int().min(1).max(365).default(30) }).parse(await req.json());
  const auth = await authFor(null);
  if (!auth) throw new HttpError(400, "Cần YOUTUBE_API_KEY trên server");
  let items: Vid[] = [];
  if (b.mode === "search") {
    if (!b.q) throw new HttpError(400, "Nhập từ khóa");
    const r = await ytData<{ items?: Vid[] }>(ctx.workspace.id, "search", { part: "snippet", type: "video", q: b.q, order: "viewCount", regionCode: b.region, maxResults: "25", publishedAfter: new Date(Date.now() - b.days * 86400000).toISOString() }, auth);
    const ids = (r.items ?? []).map((i) => (typeof i.id === "string" ? i.id : i.id.videoId)).filter(Boolean) as string[];
    if (ids.length) items = (await ytData<{ items?: Vid[] }>(ctx.workspace.id, "videos", { part: "snippet,statistics", id: ids.join(",") }, auth)).items ?? [];
  } else {
    items = (await ytData<{ items?: Vid[] }>(ctx.workspace.id, "videos", { part: "snippet,statistics", chart: "mostPopular", regionCode: b.region, maxResults: "25" }, auth)).items ?? [];
  }
  const source = b.mode === "search" ? "YT_SEARCH" : "YT_MOST_POPULAR";
  await prisma.trendItem.createMany({ data: items.map((v) => {
    const id = typeof v.id === "string" ? v.id : v.id.videoId!;
    return { workspaceId: ctx.workspace.id, keyword: b.mode === "search" ? b.q! : `mostPopular ${b.region}`, title: v.snippet.title, url: `https://www.youtube.com/watch?v=${id}`, source, channelTitle: v.snippet.channelTitle, viewCount: v.statistics?.viewCount ? Math.min(2147483647, Number(v.statistics.viewCount)) : null, publishedAt: new Date(v.snippet.publishedAt) };
  }) });
  await audit(ctx, "trends.fetch", "TrendItem", undefined, b);
  return NextResponse.json({ message: `Đã lưu ${items.length} video xu hướng (${source})` });
});
