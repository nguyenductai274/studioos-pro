import type { Role } from "@prisma/client";

export type Permission =
  | "channels.manage"
  | "revenue.view"
  | "revenue.manage"
  | "users.manage"
  | "settings.manage"
  | "oauth.manage"
  | "content.edit"
  | "comments.reply"
  | "automation.manage"
  | "audit.view"
  | "sensitive.view";

export const MATRIX: Record<Role, Permission[] | "*"> = {
  SUPER_ADMIN: "*",
  MANAGER: ["channels.manage", "revenue.view", "revenue.manage", "oauth.manage", "content.edit", "comments.reply", "automation.manage", "audit.view", "sensitive.view"],
  SCRIPTWRITER: ["content.edit"],
  EDITOR: ["content.edit"],
  THUMBNAIL_DESIGNER: ["content.edit"],
  SEO_SPECIALIST: ["content.edit"],
  REVIEWER: ["content.edit", "comments.reply"],
  VIEWER: [],
};

export function can(role: Role, perm: Permission): boolean {
  const p = MATRIX[role];
  return p === "*" || p.includes(perm);
}

/** Vai trò chỉ thấy các kênh được phân công */
export function isChannelScoped(role: Role): boolean {
  return role !== "SUPER_ADMIN" && role !== "MANAGER";
}

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  MANAGER: "Manager",
  SCRIPTWRITER: "Scriptwriter",
  EDITOR: "Editor",
  THUMBNAIL_DESIGNER: "Thumbnail Designer",
  SEO_SPECIALIST: "SEO Specialist",
  REVIEWER: "Reviewer",
  VIEWER: "Viewer",
};
