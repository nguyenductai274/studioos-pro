// Đọc biến môi trường phía server. Không import file này vào client component.
export const env = {
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  sessionSecret: process.env.SESSION_SECRET ?? "",
  tokenKey: process.env.TOKEN_ENCRYPTION_KEY ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  youtubeApiKey: process.env.YOUTUBE_API_KEY ?? "",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5",
  ytDailyQuota: Number(process.env.YOUTUBE_DAILY_QUOTA ?? 10000),
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID ?? "",
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM ?? "",
  notifyEmailTo: process.env.NOTIFY_EMAIL_TO ?? "",
  backupDir: process.env.BACKUP_DIR ?? "backups",
};

export function integrationStatus() {
  return {
    googleOAuth: Boolean(env.googleClientId && env.googleClientSecret),
    youtubeApiKey: Boolean(env.youtubeApiKey),
    anthropic: Boolean(env.anthropicApiKey),
    tokenKey: Boolean(env.tokenKey),
    telegram: Boolean(env.telegramBotToken && env.telegramChatId),
    email: Boolean(env.smtpHost && env.smtpFrom && env.notifyEmailTo),
  };
}
