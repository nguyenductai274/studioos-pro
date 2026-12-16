# Kiến trúc STUDIOOS PRO

## Thư mục

```
app/
  (app)/            Trang có đăng nhập (20 module + thông báo); layout chung = Sidebar + TopBar
  api/              REST API (Route Handlers) — mọi route gọi requireApi(permission)
  login/            Trang đăng nhập
  go/[id]/          Chuyển hướng tới kênh/Studio (ẩn URL thật khi Stealth Mode)
components/         UI (server + client). components/ui = bộ component cơ bản
lib/                Logic server: auth, rbac, scope, youtube, sync, schedule, report, automations, backup…
prisma/             schema.prisma, migrations, seed.ts (dữ liệu chính thức), seed-demo.ts (DEMO)
worker/             Worker node-cron chạy job tự động hóa
scripts/            set-password.ts
tests/              Unit test (node:test)
```

## Luồng dữ liệu YouTube

1. **Data API (API key hoặc OAuth)** — `lib/sync.ts#syncChannel`: `channels.list` → cập nhật số công khai + ghi `ChannelMetric` (1 snapshot/ngày); `playlistItems` (uploads) → `videos.list` → `Video` + `VideoMetric`; cập nhật mốc vòng đời; đối chiếu lịch.
2. **Analytics API (chỉ OAuth)** — `syncAnalytics`: views, watch time, avg view duration, subs gained/lost, likes, comments theo ngày (`AnalyticsDaily`), `estimatedRevenue` nếu có quyền monetary, breakdown quốc gia/traffic 28 ngày (`AnalyticsBreakdown`).
3. **Quota** — `ApiQuota` theo ngày giờ Pacific; `ytData` từ chối gọi khi sắp vượt `YOUTUBE_DAILY_QUOTA`; `fetchRetry` backoff cho 429/5xx.
4. **Token** — `ChannelCredential` lưu access/refresh token mã hóa AES-256-GCM; `getAccessToken` tự refresh, `invalid_grant` → `REVOKED`.

## Lịch đăng

- `lib/schedule-core.ts` (thuần, có test): sinh `slotKey` theo luật kênh — `EVERY_N_DAYS` tính từ ngày bắt đầu (giữ đúng pha), `WEEKDAYS` (vd Thứ 2 + Thứ 6; ngày bắt đầu chỉ là mốc lịch sử).
- `lib/schedule.ts#generateSchedule`: tạo slot trong horizon 30/60/90 ngày, giờ đăng theo kênh (fallback giờ mặc định workspace), quy đổi múi giờ → lưu UTC. Slot `isManual` (kéo-thả, thêm tay) và slot đã `SKIPPED` không bao giờ bị tạo lại/ghi đè.
- `verifySchedule`: khớp slot với video thật đã đồng bộ → `ON_TIME` / `LATE` / `MISSED` / `UNVERIFIED` (chưa có dữ liệu) / `PENDING` (tương lai). Không bao giờ giả định video quá khứ đã đăng.

## Phân quyền

- `lib/rbac.ts`: ma trận quyền 8 vai trò. `lib/scope.ts#channelWhere`: vai trò không phải Super Admin/Manager chỉ thấy kênh được phân công (`ChannelAssignment`) — điều kiện phạm vi đặt trong `AND` nên không thể bị ghi đè bởi tham số `id`.
- `requirePage` / `requireApi(permission)` ở mọi trang/API; `assertChannelAccess` cho thao tác trên một kênh.
- Workspace DEMO (`isDemo`) chỉ Super Admin/Manager chuyển vào; demo chặn đồng bộ, OAuth, gửi bình luận, tự động hóa.

## Stealth Mode

Cookie `sos_stealth=1`. Áp dụng phía server: `lib/stealth.ts#viewChannel` (tên → "Channel #NN", ẩn avatar/ID/handle/brand, link qua `/go/[id]`), `maskRows` cho API CRUD, báo cáo/Excel/CSV, log tự động hóa, email người dùng. Doanh thu ẩn theo `sos_stealth_rev`. Form chỉnh sửa kênh không render khi bật Stealth.

## Tự động hóa

`Automation` (key, cron, action, enabled, maxRetries, config) + `AutomationRun` (log, attempt, dryRun). `lib/automations.ts#runAutomation` chạy action với retry (backoff 5s × lần), ghi lịch sử, tạo `Notification` (chống trùng `dedupeKey`), gửi Telegram/email nếu cấu hình. Worker nạp lại danh sách job mỗi phút, cron chạy theo múi giờ hiển thị của workspace.

Actions: `SYNC_YOUTUBE`, `GENERATE_SCHEDULE`, `DAILY_REPORT`, `SYNC_COMPETITORS`, `DETECT_VIRAL`, `LATE_ALERT`, `INACTIVE_ALERT`, `QUOTA_ALERT`, `OAUTH_CHECK`, `YPP_REMINDER`, `BACKUP`.

## Bảng dữ liệu (Prisma)

| Nhóm | Bảng |
|---|---|
| Workspace & người dùng | Workspace, User, ChannelAssignment, Setting, AuditLog, Notification |
| Kênh | Channel, ChannelGroup, MusicLibrary, ChannelMusicLibrary, ChannelCredential, ChannelMetric, ChannelMilestone, YppEntry |
| YouTube | Video, VideoMetric, AnalyticsDaily, AnalyticsBreakdown, Comment, ApiQuota |
| Sản xuất | VideoProject, ScheduleSlot, Task, Asset, PromptTemplate, AiTool, AiTask, TitleVariant, Keyword |
| Thị trường | Competitor, CompetitorMetric, CompetitorVideo, TrendItem |
| Tài chính | Revenue (ESTIMATED / RECEIVED, USD/VND), Expense |
| Tự động hóa | Automation, AutomationRun, ReplyTemplate |

Thời gian lưu UTC; ngày thuần (`@db.Date`) cho ngày tạo/nhận/bắt đầu đăng kênh và snapshot.

## API chính

| Endpoint | Mô tả |
|---|---|
| `POST /api/auth/login`, `/logout` | Đăng nhập (rate limit) |
| `GET/POST /api/r/{resource}`, `PATCH/DELETE /api/r/{resource}/{id}` | CRUD chung: expense, revenue, competitor, keyword, asset, task, aiTool, promptTemplate, replyTemplate, trendItem, channelGroup, musicLibrary, titleVariant, user |
| `POST /api/channels`, `PATCH/DELETE /api/channels/{id}` | Kênh |
| `POST /api/sync` | Đồng bộ một kênh / cả workspace |
| `POST /api/schedule/generate`, `/api/schedule/slots`, `PATCH/DELETE /api/schedule/slots/{id}` | Lịch đăng |
| `GET/POST /api/projects`, `PATCH/DELETE /api/projects/{id}`, `POST …/duplicate` | Dự án video |
| `POST /api/production/run` | Chạy 1 bước Xưởng sản xuất bằng Claude |
| `/api/ai/tasks…` | Hàng đợi AI |
| `POST /api/ypp` | Nhập số liệu tab Kiếm tiền |
| `/api/comments/sync`, `PATCH /api/comments/{id}`, `POST …/ai`, `POST …/send` | Bình luận (duyệt trước khi gửi) |
| `/api/competitors/sync`, `/api/competitors/report` | Đối thủ |
| `POST /api/trends/fetch` | Xu hướng |
| `GET /api/reports/daily?date=&format=json|txt|csv|xlsx` | Báo cáo ngày |
| `PATCH /api/automations/{id}`, `POST …/run` | Tự động hóa |
| `/api/oauth/google/start|callback|revoke` | OAuth từng kênh |
| `GET/PATCH /api/settings` | Cài đặt (validate từng khóa) |
| `GET /api/backup`, `POST /api/backup/restore?dryRun=1` | Backup/khôi phục |
| `GET /api/export/projects` | Xuất Excel dự án |
| `POST /api/team/assign` | Phân công kênh |
| `GET /api/health` | Kiểm tra DB |
