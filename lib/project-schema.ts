import { z } from "zod";
const s = z.string().max(200000).optional().nullable().transform((v) => (v === "" ? null : v));
const dt = z.string().optional().nullable().transform((v) => (v ? new Date(v) : null));

export const projectSchema = z.object({
  title: z.string().trim().min(1).max(300),
  channelId: z.string().optional().nullable().transform((v) => v || null),
  topic: s, stage: z.enum(["IDEA", "RESEARCH", "SCRIPT", "PROMPT", "VOICE", "IMAGE", "VIDEO", "EDIT", "THUMBNAIL", "SEO", "REVIEW", "SCHEDULED", "PUBLISHED", "ANALYZE"]).optional(),
  format: z.enum(["LONG", "SHORT"]).optional(), preset: s, language: s, market: s,
  durationTargetMin: z.coerce.number().int().min(0).max(600).optional().nullable(),
  referenceUrls: s, mainKeyword: s, script: s, imagePrompts: s, videoPrompts: s, thumbnailPrompt: s, voice: s, music: s, subtitle: s,
  videoFileUrl: s, thumbnailUrl: s, seoTitle: s, description: s, tags: s, hashtags: s, pinnedComment: s,
  plannedPublishAt: dt, deadline: dt, assigneeId: z.string().optional().nullable().transform((v) => v || null),
  cost: z.coerce.number().min(0).optional().nullable(), costCurrency: z.enum(["USD", "VND"]).optional(), notes: s,
  youtubeVideoId: s, isTemplate: z.boolean().optional(), sortIndex: z.number().int().optional(),
  checklist: z.record(z.string(), z.object({ done: z.boolean(), by: z.string().optional(), at: z.string().optional(), note: z.string().optional() })).optional(),
  outputs: z.record(z.string(), z.string()).optional(),
});
