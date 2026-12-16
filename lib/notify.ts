import nodemailer from "nodemailer";
import { prisma } from "./db";
import { env } from "./env";

export type NotifyInput = { level?: "INFO" | "WARN" | "ERROR" | "SUCCESS"; title: string; body?: string; link?: string; dedupeKey?: string; external?: boolean };

/** Tạo thông báo trong app (chống trùng bằng dedupeKey) và tùy chọn gửi Telegram/email. Trả về true nếu là thông báo mới. */
export async function notify(workspaceId: string, n: NotifyInput): Promise<boolean> {
  if (n.dedupeKey) {
    const ex = await prisma.notification.findUnique({ where: { workspaceId_dedupeKey: { workspaceId, dedupeKey: n.dedupeKey } } });
    if (ex) return false;
  }
  await prisma.notification.create({ data: { workspaceId, level: n.level ?? "INFO", title: n.title, body: n.body, link: n.link, dedupeKey: n.dedupeKey } });
  if (n.external) await sendExternal(`${n.title}${n.body ? `\n\n${n.body}` : ""}`).catch(() => undefined);
  return true;
}

export async function sendTelegram(text: string) {
  if (!env.telegramBotToken || !env.telegramChatId) return false;
  const chunks = text.match(/[\s\S]{1,3900}/g) ?? [];
  for (const c of chunks) {
    const r = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: env.telegramChatId, text: c, disable_web_page_preview: true }) });
    if (!r.ok) throw new Error(`Telegram ${r.status}`);
  }
  return true;
}

export async function sendEmail(subject: string, text: string) {
  if (!env.smtpHost || !env.smtpFrom || !env.notifyEmailTo) return false;
  const t = nodemailer.createTransport({ host: env.smtpHost, port: env.smtpPort, secure: env.smtpPort === 465, auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined });
  await t.sendMail({ from: env.smtpFrom, to: env.notifyEmailTo, subject, text });
  return true;
}

export async function sendExternal(text: string, subject = "StudioOS Pro") {
  const out: string[] = [];
  if (await sendTelegram(text).catch((e) => { out.push(`Telegram lỗi: ${(e as Error).message}`); return false; })) out.push("Telegram ✓");
  if (await sendEmail(subject, text).catch((e) => { out.push(`Email lỗi: ${(e as Error).message}`); return false; })) out.push("Email ✓");
  return out;
}
