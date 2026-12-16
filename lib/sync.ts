// Đồng bộ dữ liệu thật từ YouTube. Không bao giờ tự sinh số liệu.
import { prisma } from "./db";
import { authFor, getAccessToken, parseChannelInput, parseIsoDuration, ytAnalytics, ytData } from "./youtube";
import { addDaysKey, keyToDate, todayKey } from "./time";
import { verifySchedule } from "./schedule";

type ChannelsResp = {
  items?: {
    id: string;
    snippet: { title: string; customUrl?: string; thumbnails?: { default?: { url: string }; medium?: { url: string } } };
    statistics?: { viewCount?: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
};
type PlaylistResp = { items?: { contentDetails: { videoId: string } }[]; nextPageToken?: string };
type VideosResp = {
  items?: {
    id: string;
    snippet: { title: string; publishedAt: string; thumbnails?: { medium?: { url: string }; default?: { url: string } } };
    contentDetails?: { duration?: string };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    status?: { privacyStatus?: string };
  }[];
};

const n = (s?: string) => (s === undefined ? null : Number(s));

/** Đồng bộ thống kê công khai + danh sách video của một kênh. Trả về log. */
export async function syncChannel(channelId: string, opts: { maxPages?: number } = {}) {
  const ch = await prisma.channel.findUniqueOrThrow({ where: { id: channelId } });
  const ws = ch.workspaceId;
  const auth = await authFor(channelId);
  if (!auth) throw new Error("Chưa có OAuth cho kênh và chưa cấu hình YOUTUBE_API_KEY");
  const source = auth.accessToken ? "YT_DATA_API_OAUTH" : "YT_DATA_API_KEY";
  try {
    const cr = await ytData<ChannelsResp>(ws, "channels", { part: "snippet,statistics,contentDetails", id: ch.youtubeChannelId }, auth);
    const item = cr.items?.[0];
    if (!item) throw new Error("YouTube không trả về kênh với Channel ID này");
    const st = item.statistics ?? {};
    const subs = st.hiddenSubscriberCount ? null : n(st.subscriberCount);
    const now = new Date();
    const today = keyToDate(todayKey(ch.timezone));
    await prisma.channel.update({
      where: { id: channelId },
      data: {
        handle: item.snippet.customUrl ?? ch.handle,
        avatarUrl: item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url ?? ch.avatarUrl,
        subscriberCount: subs,
        hiddenSubscribers: Boolean(st.hiddenSubscriberCount),
        viewCount: n(st.viewCount),
        videoCount: n(st.videoCount),
        statsSource: source,
        statsSyncedAt: now,
        lastSyncError: null,
      },
    });
    await prisma.channelMetric.upsert({
      where: { channelId_date: { channelId, date: today } },
      create: { channelId, date: today, subscriberCount: subs, viewCount: n(st.viewCount), videoCount: n(st.videoCount), source },
      update: { subscriberCount: subs, viewCount: n(st.viewCount), videoCount: n(st.videoCount), source },
    });

    // Danh sách video qua playlist uploads (1 unit/trang) — rẻ hơn search (100 units)
    const uploads = item.contentDetails?.relatedPlaylists?.uploads;
    let videoTotal = 0;
    if (uploads) {
      const known = new Set((await prisma.video.findMany({ where: { channelId }, select: { youtubeVideoId: true } })).map((v) => v.youtubeVideoId));
      const ids: string[] = [];
      let page: string | undefined;
      for (let i = 0; i < (opts.maxPages ?? 4); i++) {
        const pr = await ytData<PlaylistResp>(ws, "playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "50", ...(page ? { pageToken: page } : {}) }, auth);
        const batch = (pr.items ?? []).map((x) => x.contentDetails.videoId);
        ids.push(...batch);
        page = pr.nextPageToken;
        if (!page || (known.size > 0 && batch.every((b) => known.has(b)))) break;
      }
      for (let i = 0; i < ids.length; i += 50) {
        const vr = await ytData<VideosResp>(ws, "videos", { part: "snippet,contentDetails,statistics,status", id: ids.slice(i, i + 50).join(",") }, auth);
        for (const v of vr.items ?? []) {
          const dur = parseIsoDuration(v.contentDetails?.duration);
          const data = {
            channelId,
            title: v.snippet.title,
            publishedAt: new Date(v.snippet.publishedAt),
            durationSec: dur,
            isShort: dur === null ? null : dur <= 180, // ước tính: Shorts tối đa 3 phút
            privacyStatus: v.status?.privacyStatus ?? null,
            thumbnailUrl: v.snippet.thumbnails?.medium?.url ?? v.snippet.thumbnails?.default?.url ?? null,
            viewCount: n(v.statistics?.viewCount),
            likeCount: n(v.statistics?.likeCount),
            commentCount: n(v.statistics?.commentCount),
            statsSyncedAt: now,
          };
          const saved = await prisma.video.upsert({ where: { youtubeVideoId: v.id }, create: { youtubeVideoId: v.id, ...data }, update: data });
          await prisma.videoMetric.upsert({
            where: { videoId_date: { videoId: saved.id, date: today } },
            create: { videoId: saved.id, date: today, viewCount: data.viewCount, likeCount: data.likeCount, commentCount: data.commentCount },
            update: { viewCount: data.viewCount, likeCount: data.likeCount, commentCount: data.commentCount },
          });
          videoTotal++;
        }
      }
    }
    await updateMilestones(channelId);
    await verifySchedule(channelId);
    return { ok: true, source, subs, views: n(st.viewCount), videosSynced: videoTotal };
  } catch (e) {
    await prisma.channel.update({ where: { id: channelId }, data: { lastSyncError: (e as Error).message } });
    throw e;
  }
}

/** Đồng bộ YouTube Analytics (chỉ khi có OAuth). Doanh thu chỉ có khi kênh đã kiếm tiền và cấp scope monetary. */
export async function syncAnalytics(channelId: string, days = 30) {
  const ch = await prisma.channel.findUniqueOrThrow({ where: { id: channelId } });
  const token = await getAccessToken(channelId);
  if (!token) return { ok: false, reason: "Kênh chưa kết nối OAuth — Analytics API yêu cầu quyền của chủ kênh" };
  const end = todayKey("America/Los_Angeles");
  const start = addDaysKey(end, -days);
  const rows = await ytAnalytics(ch.workspaceId, token, {
    startDate: start,
    endDate: end,
    dimensions: "day",
    metrics: "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments,shares",
  });
  let revenueRows: Record<string, unknown>[] = [];
  let revenueNote = "";
  try {
    revenueRows = await ytAnalytics(ch.workspaceId, token, { startDate: start, endDate: end, dimensions: "day", metrics: "estimatedRevenue" });
  } catch (e) {
    revenueNote = (e as Error).message; // kênh chưa kiếm tiền / thiếu scope -> để null
  }
  const rev = new Map(revenueRows.map((r) => [String(r.day), Number(r.estimatedRevenue)]));
  for (const r of rows) {
    const date = keyToDate(String(r.day));
    const data = {
      views: Number(r.views),
      estimatedMinutesWatched: Number(r.estimatedMinutesWatched),
      averageViewDuration: Number(r.averageViewDuration),
      subscribersGained: Number(r.subscribersGained),
      subscribersLost: Number(r.subscribersLost),
      likes: Number(r.likes),
      comments: Number(r.comments),
      shares: Number(r.shares),
      estimatedRevenue: rev.has(String(r.day)) ? rev.get(String(r.day))! : null,
      fetchedAt: new Date(),
    };
    await prisma.analyticsDaily.upsert({ where: { channelId_date: { channelId, date } }, create: { channelId, date, ...data }, update: data });
  }
  // Breakdown 28 ngày: quốc gia và nguồn traffic
  const s28 = addDaysKey(end, -28);
  for (const [kind, dim] of [["COUNTRY", "country"], ["TRAFFIC_SOURCE", "insightTrafficSourceType"]] as const) {
    try {
      const br = await ytAnalytics(ch.workspaceId, token, { startDate: s28, endDate: end, dimensions: dim, metrics: "views,estimatedMinutesWatched", sort: "-views", maxResults: "25" });
      for (const r of br) {
        const key = String(r[dim]);
        const where = { channelId_kind_key_startDate_endDate: { channelId, kind, key, startDate: keyToDate(s28), endDate: keyToDate(end) } };
        const data = { views: Number(r.views), minutes: Number(r.estimatedMinutesWatched), fetchedAt: new Date() };
        await prisma.analyticsBreakdown.upsert({ where, create: { channelId, kind, key, startDate: keyToDate(s28), endDate: keyToDate(end), ...data }, update: data });
      }
    } catch {
      /* bỏ qua breakdown lỗi */
    }
  }
  return { ok: true, days: rows.length, revenueNote };
}

type ThreadsResp = {
  items?: {
    id: string;
    snippet: {
      videoId?: string;
      totalReplyCount?: number;
      topLevelComment: { id: string; snippet: { authorDisplayName: string; textOriginal: string; publishedAt: string; likeCount: number } };
    };
    replies?: { comments: { snippet: { authorChannelId?: { value: string } } }[] };
  }[];
};

export async function syncComments(channelId: string) {
  const ch = await prisma.channel.findUniqueOrThrow({ where: { id: channelId } });
  const token = await getAccessToken(channelId);
  const auth = token ? { accessToken: token } : await authFor(null);
  if (!auth) throw new Error("Cần OAuth hoặc API key để lấy bình luận");
  const r = await ytData<ThreadsResp>(ch.workspaceId, "commentThreads", { part: "snippet,replies", allThreadsRelatedToChannelId: ch.youtubeChannelId, maxResults: "100", order: "time" }, auth);
  const titles = new Map((await prisma.video.findMany({ where: { channelId }, select: { youtubeVideoId: true, title: true } })).map((v) => [v.youtubeVideoId, v.title]));
  let count = 0;
  for (const t of r.items ?? []) {
    const c = t.snippet.topLevelComment.snippet;
    const ownerReplied = (t.replies?.comments ?? []).some((x) => x.snippet.authorChannelId?.value === ch.youtubeChannelId);
    const data = {
      channelId,
      videoYoutubeId: t.snippet.videoId ?? null,
      videoTitle: t.snippet.videoId ? titles.get(t.snippet.videoId) ?? null : null,
      author: c.authorDisplayName,
      text: c.textOriginal,
      publishedAt: new Date(c.publishedAt),
      likeCount: c.likeCount,
      hasOwnerReply: ownerReplied,
      sentiment: classifyComment(c.textOriginal),
      syncedAt: new Date(),
    };
    await prisma.comment.upsert({
      where: { youtubeCommentId: t.snippet.topLevelComment.id },
      create: { youtubeCommentId: t.snippet.topLevelComment.id, ...data },
      update: { ...data, sentiment: undefined },
    });
    count++;
  }
  return { ok: true, count };
}

/** Phân loại nội bộ bằng luật đơn giản (không phải AI, không chính xác tuyệt đối) */
export function classifyComment(text: string): string {
  const t = text.toLowerCase();
  if (/[?？]|\b(how|what|why|when|where|which|can you|is it)\b|どう|なぜ|ですか|không\?|sao/.test(t)) return "QUESTION";
  if (/\b(fake|bad|boring|worst|hate|dislike|clickbait|wrong|ai slop)\b|つまらない|嫌い|tệ|dở/.test(t)) return "NEGATIVE";
  if (/\b(love|great|amazing|awesome|beautiful|thanks|thank you|wow|best|incredible)\b|すごい|最高|ありがとう|hay|tuyệt|❤|🔥|👍/.test(t)) return "POSITIVE";
  return "NEUTRAL";
}

export async function updateMilestones(channelId: string) {
  const first = await prisma.video.findFirst({ where: { channelId, publishedAt: { not: null } }, orderBy: { publishedAt: "asc" } });
  if (first?.publishedAt) {
    await prisma.channelMilestone.upsert({
      where: { channelId_key: { channelId, key: "FIRST_VIDEO" } },
      create: { channelId, key: "FIRST_VIDEO", reachedAt: first.publishedAt, source: "YT_DATA_API" },
      update: { reachedAt: first.publishedAt },
    });
  }
  for (const target of [100, 500, 1000]) {
    const key = `SUBS_${target}`;
    const exists = await prisma.channelMilestone.findUnique({ where: { channelId_key: { channelId, key } } });
    if (exists) continue;
    const m = await prisma.channelMetric.findFirst({ where: { channelId, subscriberCount: { gte: target } }, orderBy: { date: "asc" } });
    if (m) await prisma.channelMilestone.create({ data: { channelId, key, reachedAt: m.date, source: "SNAPSHOT (ngày phát hiện, không phải thời điểm chính xác)" } });
  }
}

type CompChannelsResp = ChannelsResp;
type SearchResp = { items?: { id: { channelId?: string; videoId?: string }; snippet: { title: string; channelTitle?: string; publishedAt?: string } }[] };

export async function resolveChannelId(workspaceId: string, input: { id?: string; handle?: string; name?: string }) {
  const auth = await authFor(null);
  if (!auth) throw new Error("Cần YOUTUBE_API_KEY để tra cứu kênh");
  if (input.id) return input.id;
  if (input.handle) {
    const r = await ytData<CompChannelsResp>(workspaceId, "channels", { part: "id", forHandle: input.handle }, auth);
    if (r.items?.[0]) return r.items[0].id;
  }
  if (input.name) {
    const r = await ytData<SearchResp>(workspaceId, "search", { part: "snippet", type: "channel", q: input.name, maxResults: "1" }, auth);
    if (r.items?.[0]?.id.channelId) return r.items[0].id.channelId;
  }
  return null;
}

export async function syncCompetitor(competitorId: string) {
  const c = await prisma.competitor.findUniqueOrThrow({ where: { id: competitorId } });
  const auth = await authFor(null);
  if (!auth) throw new Error("Cần YOUTUBE_API_KEY để theo dõi đối thủ (dữ liệu công khai)");
  try {
    let ytId = c.youtubeChannelId;
    if (!ytId) {
      const fromUrl = c.url ? parseChannelInput(c.url) : {};
      const handle = fromUrl.handle ?? (c.handle ? (c.handle.startsWith("@") ? c.handle : "@" + c.handle) : undefined);
      ytId = await resolveChannelId(c.workspaceId, { id: fromUrl.id, handle, name: handle ? undefined : c.name });
      if (!ytId) throw new Error("Không tìm thấy Channel ID — hãy nhập URL/Channel ID chính xác");
    }
    const r = await ytData<ChannelsResp>(c.workspaceId, "channels", { part: "snippet,statistics,contentDetails", id: ytId }, auth);
    const it = r.items?.[0];
    if (!it) throw new Error("Channel ID không hợp lệ");
    const st = it.statistics ?? {};
    const subs = st.hiddenSubscriberCount ? null : n(st.subscriberCount);
    const date = keyToDate(todayKey("UTC"));
    await prisma.competitor.update({
      where: { id: c.id },
      data: {
        youtubeChannelId: ytId,
        name: it.snippet.title,
        handle: it.snippet.customUrl ?? c.handle,
        thumbnailUrl: it.snippet.thumbnails?.default?.url ?? null,
        subscriberCount: subs,
        hiddenSubscribers: Boolean(st.hiddenSubscriberCount),
        viewCount: n(st.viewCount),
        videoCount: n(st.videoCount),
        syncedAt: new Date(),
        lastError: null,
      },
    });
    await prisma.competitorMetric.upsert({
      where: { competitorId_date: { competitorId: c.id, date } },
      create: { competitorId: c.id, date, subscriberCount: subs, viewCount: n(st.viewCount), videoCount: n(st.videoCount) },
      update: { subscriberCount: subs, viewCount: n(st.viewCount), videoCount: n(st.videoCount) },
    });
    const uploads = it.contentDetails?.relatedPlaylists?.uploads;
    if (uploads) {
      const pr = await ytData<PlaylistResp>(c.workspaceId, "playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "25" }, auth);
      const ids = (pr.items ?? []).map((x) => x.contentDetails.videoId);
      if (ids.length) {
        const vr = await ytData<VideosResp>(c.workspaceId, "videos", { part: "snippet,contentDetails,statistics", id: ids.join(",") }, auth);
        for (const v of vr.items ?? []) {
          const prev = await prisma.competitorVideo.findUnique({ where: { youtubeVideoId: v.id } });
          const views = n(v.statistics?.viewCount);
          const base = {
            title: v.snippet.title,
            publishedAt: new Date(v.snippet.publishedAt),
            thumbnailUrl: v.snippet.thumbnails?.medium?.url ?? null,
            durationSec: parseIsoDuration(v.contentDetails?.duration),
            viewCount: views,
            statsAt: new Date(),
          };
          if (prev) {
            await prisma.competitorVideo.update({ where: { id: prev.id }, data: { ...base, prevViewCount: prev.viewCount, prevViewAt: prev.statsAt } });
          } else {
            await prisma.competitorVideo.create({ data: { ...base, competitorId: c.id, youtubeVideoId: v.id } });
          }
        }
      }
    }
    return { ok: true };
  } catch (e) {
    await prisma.competitor.update({ where: { id: c.id }, data: { lastError: (e as Error).message } });
    throw e;
  }
}

export async function syncWorkspace(workspaceId: string, withAnalytics = true) {
  const chans = await prisma.channel.findMany({ where: { workspaceId, status: { not: "ARCHIVED" } } });
  const results: { channel: string; ok: boolean; message: string }[] = [];
  for (const c of chans) {
    try {
      const r = await syncChannel(c.id);
      let msg = `subs=${r.subs ?? "ẩn"} views=${r.views} videos=${r.videosSynced} (${r.source})`;
      if (withAnalytics) {
        const a = await syncAnalytics(c.id).catch((e) => ({ ok: false, reason: (e as Error).message }));
        msg += a.ok ? " · analytics OK" : ` · analytics: ${"reason" in a ? a.reason : ""}`;
      }
      results.push({ channel: c.name, ok: true, message: msg });
    } catch (e) {
      results.push({ channel: c.name, ok: false, message: (e as Error).message });
    }
  }
  return results;
}
