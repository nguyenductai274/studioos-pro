// Registry CRUD dùng chung cho các bảng đơn giản. Mỗi resource có schema zod (whitelist trường) và quyền.
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import type { Permission } from "./rbac";

const optStr = z.string().trim().max(20000).optional().nullable().transform((v) => (v === "" ? null : v));
const optUrl = z.string().trim().max(2000).optional().nullable().transform((v) => (v ? v : null)).refine((v) => !v || /^https?:\/\//.test(v), "URL phải bắt đầu bằng http(s)://");
const optId = z.string().optional().nullable().transform((v) => (v ? v : null));
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}/).transform((v) => new Date(v.slice(0, 10) + "T00:00:00.000Z"));
const optDateTime = z.string().optional().nullable().transform((v) => (v ? new Date(v) : null));
const tags = z.union([z.array(z.string()), z.string()]).optional().transform((v) => (Array.isArray(v) ? v : (v ?? "").split(",").map((s) => s.trim()).filter(Boolean)));
const money = z.coerce.number().finite().min(0).max(1e12);
const currency = z.enum(["USD", "VND"]).default("USD");

type Delegate = {
  findMany: (a: unknown) => Promise<unknown[]>;
  create: (a: unknown) => Promise<{ id: string }>;
  update: (a: unknown) => Promise<unknown>;
  delete: (a: unknown) => Promise<unknown>;
  findFirst: (a: unknown) => Promise<unknown>;
};

export type ResourceDef = {
  model: () => Delegate;
  schema: z.ZodTypeAny;
  read?: Permission;
  write: Permission | "any_editor";
  orderBy: Record<string, "asc" | "desc">[] | Record<string, "asc" | "desc">;
  include?: Record<string, unknown>;
  search?: string[];
  /** Có trường channelId: áp dụng phạm vi kênh của user */
  channelField?: boolean;
  beforeSave?: (data: Record<string, unknown>, isCreate: boolean) => Promise<Record<string, unknown>>;
  omit?: string[];
};

const d = (m: keyof typeof prisma) => () => prisma[m] as unknown as Delegate;

export const RESOURCES: Record<string, ResourceDef> = {
  expense: {
    model: d("expense"),
    read: "revenue.view",
    write: "revenue.manage",
    orderBy: { date: "desc" },
    include: { channel: { select: { id: true, name: true, code: true, color: true, youtubeChannelId: true, handle: true, avatarUrl: true } } },
    channelField: true,
    search: ["note", "category"],
    schema: z.object({ channelId: optId, category: z.enum(["PRODUCTION", "AI", "STAFF", "ASSETS", "SOFTWARE", "OTHER"]), amount: money, currency, date: dateOnly, note: optStr }),
  },
  revenue: {
    model: d("revenue"),
    read: "revenue.view",
    write: "revenue.manage",
    orderBy: { date: "desc" },
    include: { channel: { select: { id: true, name: true, code: true, color: true, youtubeChannelId: true, handle: true, avatarUrl: true } } },
    channelField: true,
    search: ["note"],
    schema: z.object({ channelId: optId, kind: z.enum(["ESTIMATED", "RECEIVED"]), amount: money, currency, date: dateOnly, source: z.string().default("MANUAL"), note: optStr }),
  },
  competitor: {
    model: d("competitor"),
    write: "content.edit",
    orderBy: { createdAt: "asc" },
    search: ["name", "handle", "niche"],
    schema: z.object({ name: z.string().trim().min(1).max(200), youtubeChannelId: optStr, handle: optStr, url: optUrl, niche: optStr, notes: optStr }),
  },
  keyword: {
    model: d("keyword"),
    write: "content.edit",
    orderBy: { createdAt: "desc" },
    channelField: true,
    include: { channel: { select: { id: true, name: true, code: true, color: true, youtubeChannelId: true, handle: true, avatarUrl: true } } },
    search: ["term", "intent", "notes"],
    schema: z.object({ term: z.string().trim().min(1).max(300), kind: z.enum(["MAIN", "SECONDARY"]).default("MAIN"), intent: optStr, channelId: optId, notes: optStr }),
  },
  asset: {
    model: d("asset"),
    write: "content.edit",
    orderBy: { createdAt: "desc" },
    channelField: true,
    include: { channel: { select: { id: true, name: true, code: true, color: true, youtubeChannelId: true, handle: true, avatarUrl: true } } },
    search: ["name", "notes", "source", "license"],
    schema: z.object({
      type: z.enum(["SCRIPT", "PROMPT", "IMAGE", "VIDEO", "THUMBNAIL", "VOICE", "MUSIC", "SFX", "LOGO", "WATERMARK", "CHARACTER_3D", "SEO_TEMPLATE", "VIDEO_TEMPLATE", "ARTGRID", "LICENSE"]),
      name: z.string().trim().min(1).max(300),
      url: optUrl,
      content: optStr,
      tags,
      channelId: optId,
      source: optStr,
      license: optStr,
      licenseUrl: optUrl,
      notes: optStr,
    }),
  },
  task: {
    model: d("task"),
    write: "content.edit",
    orderBy: [{ status: "asc" }, { priority: "asc" }, { dueDate: "asc" }],
    channelField: true,
    include: { channel: { select: { id: true, name: true, code: true, color: true, youtubeChannelId: true, handle: true, avatarUrl: true } }, assignee: { select: { id: true, name: true } }, videoProject: { select: { id: true, title: true } } },
    search: ["title", "notes"],
    schema: z.object({
      title: z.string().trim().min(1).max(300),
      type: z.enum(["SCRIPT", "EDIT", "THUMBNAIL", "VOICE", "SEO", "REVIEW", "UPLOAD", "RESEARCH", "OTHER"]).default("OTHER"),
      status: z.enum(["TODO", "DOING", "BLOCKED", "DONE"]).default("TODO"),
      priority: z.coerce.number().int().min(1).max(3).default(2),
      channelId: optId,
      videoProjectId: optId,
      assigneeId: optId,
      dueDate: optDateTime,
      notes: optStr,
    }),
    beforeSave: async (data) => ({ ...data, ...(data.status === "DONE" ? { completedAt: new Date() } : data.status ? { completedAt: null } : {}) }),
  },
  aiTool: {
    model: d("aiTool"),
    write: "settings.manage",
    orderBy: { name: "asc" },
    search: ["name", "strengths"],
    schema: z.object({ name: z.string().trim().min(1), vendor: optStr, url: optUrl, plan: optStr, strengths: optStr, hasApi: z.coerce.boolean().default(false), notes: optStr }),
  },
  promptTemplate: {
    model: d("promptTemplate"),
    write: "content.edit",
    orderBy: { updatedAt: "desc" },
    search: ["name", "body", "category"],
    schema: z.object({ name: z.string().trim().min(1).max(200), category: z.string().trim().min(1).max(50), preset: optStr, body: z.string().min(1).max(50000) }),
  },
  replyTemplate: {
    model: d("replyTemplate"),
    write: "comments.reply",
    orderBy: { name: "asc" },
    schema: z.object({ name: z.string().trim().min(1).max(200), body: z.string().min(1).max(10000) }),
  },
  trendItem: {
    model: d("trendItem"),
    write: "content.edit",
    orderBy: { createdAt: "desc" },
    search: ["title", "keyword", "notes", "channelTitle"],
    schema: z.object({ keyword: optStr, title: z.string().trim().min(1).max(500), url: optUrl, source: z.string().default("MANUAL"), channelTitle: optStr, viewCount: z.coerce.number().int().optional().nullable(), notes: optStr }),
  },
  channelGroup: {
    model: d("channelGroup"),
    write: "channels.manage",
    orderBy: { name: "asc" },
    schema: z.object({ name: z.string().trim().min(1).max(100), color: optStr }),
  },
  musicLibrary: {
    model: d("musicLibrary"),
    write: "channels.manage",
    orderBy: { name: "asc" },
    schema: z.object({ name: z.string().trim().min(1).max(200), url: optUrl, notes: optStr }),
  },
  titleVariant: {
    model: d("titleVariant"),
    write: "content.edit",
    orderBy: { createdAt: "desc" },
    include: { videoProject: { select: { id: true, title: true } } },
    search: ["text", "result"],
    schema: z.object({ videoProjectId: optId, kind: z.enum(["TITLE", "THUMBNAIL"]).default("TITLE"), text: z.string().trim().min(1).max(500), imageUrl: optUrl, chosen: z.coerce.boolean().default(false), result: optStr }),
    beforeSave: async (data) => {
      if (data.kind === "TITLE" || data.text) {
        const { seoScore } = await import("./seo");
        return { ...data, internalScore: typeof data.text === "string" ? seoScore(data.text as string, "").score : undefined };
      }
      return data;
    },
  },
  user: {
    model: d("user"),
    read: "users.manage",
    write: "users.manage",
    orderBy: { createdAt: "asc" },
    omit: ["passwordHash"],
    search: ["name", "email"],
    schema: z.object({
      name: z.string().trim().min(1).max(200),
      email: z.string().trim().toLowerCase().email(),
      role: z.enum(["SUPER_ADMIN", "MANAGER", "SCRIPTWRITER", "EDITOR", "THUMBNAIL_DESIGNER", "SEO_SPECIALIST", "REVIEWER", "VIEWER"]),
      team: optStr,
      department: optStr,
      active: z.coerce.boolean().default(true),
      password: z.string().min(10, "Mật khẩu tối thiểu 10 ký tự").max(200).optional().or(z.literal("")),
    }),
    beforeSave: async (data) => {
      const { password, ...rest } = data as { password?: string };
      return password ? { ...rest, passwordHash: await bcrypt.hash(password, 12) } : rest;
    },
  },
};

export function stripOmitted(def: ResourceDef, rows: unknown[]) {
  if (!def.omit) return rows;
  return rows.map((r) => {
    const o = { ...(r as Record<string, unknown>) };
    for (const k of def.omit!) delete o[k];
    return o;
  });
}
