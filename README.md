# STUDIOOS PRO — YouTube Multi-Channel Command Center

Hệ thống quản lý nhiều kênh YouTube cho workspace **ĐỨC TÀI – YOUTUBE COMMAND CENTER**: lịch đăng tự động, xưởng sản xuất video có AI, Kanban nội dung, analytics, YPP, doanh thu/chi phí, bình luận, đối thủ, SEO, báo cáo ngày, tự động hóa và kết nối YouTube API chính thức (OAuth).

> Hệ thống **không tự tạo** views, subscribers, doanh thu, CTR, RPM. Chỗ nào chưa có dữ liệu thật sẽ hiển thị **N/A** kèm nguồn dữ liệu. Dữ liệu mẫu chỉ nằm trong workspace **DEMO** tách biệt.

Tình trạng chi tiết (đã kiểm thử / chưa kiểm thử): xem [PROJECT_STATUS.md](PROJECT_STATUS.md).

---

## 1. Công nghệ

| Phần | Công nghệ |
|---|---|
| Web | Next.js 15 (App Router) + React 19 + TypeScript, Tailwind CSS, lucide-react, Recharts |
| Backend | Route Handlers của Next.js (REST JSON), zod validate, RBAC kiểm tra ở server |
| Database | PostgreSQL 16 + Prisma ORM (38 bảng, migration trong `prisma/migrations`) |
| Worker | `worker/index.ts` (node-cron) chạy các job tự động hóa |
| YouTube | YouTube Data API v3 + YouTube Analytics API (REST, OAuth 2.0 từng kênh) |
| AI | Anthropic SDK chính thức (`@anthropic-ai/sdk`), mặc định `claude-opus-5-5`; các công cụ khác dùng Copy prompt → Mở công cụ → Dán kết quả |
| Bảo mật | Phiên JWT (HS256, cookie httpOnly), bcrypt, AES-256-GCM cho token OAuth, rate limit, audit log |

## 2. Cài đặt trên Windows (chạy local)

### 2.1. Cần cài trước
1. **Node.js 22 LTS** — https://nodejs.org (chọn bản Windows Installer, tick "Add to PATH").
2. **PostgreSQL 16** — https://www.postgresql.org/download/windows/ (ghi nhớ mật khẩu user `postgres`).
   *Hoặc* dùng Docker Desktop (xem mục 5) để khỏi cài PostgreSQL.
3. (Tùy chọn) **Git**.

### 2.2. Tạo database
Mở **SQL Shell (psql)** hoặc pgAdmin, đăng nhập user `postgres`, chạy:
```sql
CREATE USER studioos WITH PASSWORD 'doi-mat-khau-nay';
CREATE DATABASE studioos OWNER studioos;
```

### 2.3. Cấu hình môi trường
Trong thư mục dự án (PowerShell):
```powershell
copy .env.example .env
```
Mở `.env` và điền tối thiểu:
- `DATABASE_URL="postgresql://studioos:doi-mat-khau-nay@localhost:5432/studioos?schema=public"`
- `SESSION_SECRET` — chuỗi ngẫu nhiên ≥ 32 ký tự
- `TOKEN_ENCRYPTION_KEY` — 32 byte base64
- `SEED_ADMIN_PASSWORD` — mật khẩu đăng nhập lần đầu (≥ 10 ký tự)

Tạo chuỗi ngẫu nhiên trên Windows (PowerShell):
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
(lệnh thứ nhất cho `SESSION_SECRET`, lệnh thứ hai cho `TOKEN_ENCRYPTION_KEY`).

### 2.4. Cài đặt & khởi tạo
> **Lỗi `npm.ps1 cannot be loaded because running scripts is disabled`?** PowerShell đang chặn script. Chạy một lần
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (gõ `Y` để xác nhận), hoặc dùng `npm.cmd` / `npx.cmd` thay cho `npm` / `npx`, hoặc dùng Command Prompt (cmd).

```powershell
npm install
```
```powershell
npm run db:migrate
```
```powershell
npm run db:seed
```
Seed tạo workspace, tài khoản Super Admin (`SEED_ADMIN_EMAIL`), 8 kênh chính thức, kho nhạc, nhóm kênh, công cụ AI, 11 job tự động hóa (mặc định TẮT). Chạy lại seed **không** ghi đè chỉnh sửa của bạn.

(Tùy chọn) Tạo workspace DEMO với dữ liệu giả lập để thử giao diện:
```powershell
npm run db:seed:demo
```

### 2.5. Chạy
Cửa sổ 1 — web:
```powershell
npm run dev
```
Cửa sổ 2 — worker tự động hóa (chỉ cần khi đã bật job):
```powershell
npm run worker
```
Mở http://localhost:3000 và đăng nhập bằng `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

Đổi mật khẩu một tài khoản:
```powershell
npm run user:password -- admin@studioos.local
```

### 2.6. Chạy bản production trên máy
```powershell
npm run build
```
```powershell
npm run start
```

## 3. Kết nối YouTube (Google Cloud)

1. Vào https://console.cloud.google.com → tạo Project.
2. **APIs & Services → Library**: bật **YouTube Data API v3** và **YouTube Analytics API**.
3. **Credentials → Create credentials → API key** → giới hạn key cho YouTube Data API v3 → dán vào `YOUTUBE_API_KEY`. Key này đủ để lấy số liệu công khai (subs, views, video), đối thủ và xu hướng.
4. **OAuth consent screen**: loại *External*, thêm scopes:
   `youtube.readonly`, `yt-analytics.readonly`, `yt-analytics-monetary.readonly`, `youtube.force-ssl`.
   Khi app ở chế độ *Testing*, thêm email Google quản lý kênh vào **Test users**.
5. **Credentials → OAuth client ID → Web application**, Authorized redirect URI:
   `http://localhost:3000/api/oauth/google/callback` (khi deploy: `https://ten-mien/api/oauth/google/callback`).
   Dán Client ID/Secret vào `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
6. Khởi động lại web, vào **API & OAuth** → bấm **Kết nối OAuth** từng kênh → đăng nhập trên trang Google → chọn đúng kênh/brand account.
   Hệ thống gọi `channels.list?mine=true` và **chỉ lưu token khi Channel ID trả về khớp** với kênh đã chọn; token được mã hóa AES-256-GCM và không bao giờ gửi ra trình duyệt. Nút **Thu hồi** gọi endpoint revoke của Google và xóa token.

Ứng dụng **không** yêu cầu mật khẩu Google và **không** thu thập cookie/phiên đăng nhập.

Quota: mặc định 10.000 units/ngày/project (reset 0h giờ Pacific). Hệ thống đếm units theo ngày PT (`YOUTUBE_DAILY_QUOTA`), dừng trước khi vượt, retry có backoff, cache kết quả trong DB và chụp snapshot mỗi ngày.

### Anthropic (tùy chọn)
Tạo API key tại https://console.anthropic.com → `ANTHROPIC_API_KEY`. Gói Claude Pro/Max, ChatGPT Plus, Gemini Ultra **không** bao gồm quyền API. Không có key, các tính năng AI vẫn dùng được theo cách Copy prompt → dán kết quả.

### Thông báo (tùy chọn)
- Telegram: tạo bot qua @BotFather → `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `NOTIFY_EMAIL_TO`.

## 4. Các module

| # | Module | Ghi chú chính |
|---|---|---|
| 01 | Tổng quan | KPI có nguồn + thời điểm cập nhật, 24h/48h/7/28 ngày từ snapshot, đồng hồ dự án, YPP từng kênh, slot hôm nay/trễ |
| 02 | Quản lý kênh | Thêm/sửa/lưu trữ, tần suất, giờ đăng, kho nhạc, phân công, cấu hình sản xuất, vòng đời 24h→90 ngày |
| 03 | Nội dung & Video | Kanban 14 giai đoạn kéo-thả, bảng, template, nhân bản, lọc, CSV/Excel |
| 04 | Lịch đăng | Ngày/Tuần/Tháng/Danh sách/Theo kênh/Theo người; nhóm A (mỗi N ngày), nhóm B (thứ cố định); lịch tay không bị ghi đè; đối chiếu YouTube |
| 05 | Xưởng sản xuất | 17 bước đầu ra, 6 preset, chạy Claude API hoặc copy prompt |
| 06 | AI Command Center | Hàng đợi tác vụ AI, template prompt, danh mục công cụ |
| 07 | Analytics | 24h…365 ngày/tùy chọn, xếp hạng, Shorts vs Long, traffic/country (OAuth) |
| 08 | YPP | Tính riêng từng kênh, nhập số liệu tab Kiếm tiền, ETA |
| 09 | Doanh thu & Chi phí | USD/VND, tỷ giá nhập tay, Lợi nhuận = Thực nhận − Chi phí, ROI N/A khi chi phí 0 |
| 10 | Bình luận | Đồng bộ, phân loại, AI nháp/dịch → **duyệt** → gửi (giới hạn 20/giờ/kênh) |
| 11 | Đối thủ | Số liệu công khai, views/ngày, tốc độ, video tăng đột biến, báo cáo thị trường AI |
| 12 | Xu hướng | search.list / mostPopular theo quốc gia + ghi tay |
| 13 | SEO & Từ khóa | Điểm nội bộ (không phải điểm YouTube), bộ từ khóa, A/B tiêu đề/thumbnail |
| 14 | Thư viện | Tài nguyên + nguồn + giấy phép, kho nhạc |
| 15 | Nhân sự | 8 vai trò, phân công kênh, ma trận quyền, audit log |
| 16 | Công việc | Giao việc, hạn, checklist trước khi đăng |
| 17 | Báo cáo | Báo cáo ngày: Excel / CSV / TXT / In-PDF / sao chép |
| 18 | Tự động hóa | 11 job, cron, retry, chạy thử, lịch sử, Telegram/email |
| 19 | API & OAuth | Trạng thái tích hợp, kết nối/thu hồi từng kênh, quota |
| 20 | Cài đặt | Giờ đăng mặc định, múi giờ, horizon lịch, ngưỡng YPP, backup/khôi phục |

Thanh trên cùng: chuyển workspace (thật/DEMO), **Ẩn danh (Stealth Mode)**, Sync YouTube, dự án mới, thông báo, sáng/tối, VI/EN.

## 5. Docker

```bash
cp .env.example .env   # điền SESSION_SECRET, TOKEN_ENCRYPTION_KEY, SEED_ADMIN_PASSWORD...
```
```bash
docker compose up -d --build
```
```bash
docker compose run --rm app npm run db:seed
```
Dịch vụ: `db` (PostgreSQL 16, volume `pgdata`), `app` (cổng 3000, tự chạy `prisma migrate deploy`), `worker` (job nền), volume `backups`.

## 6. Deploy production

- Cần: Node 22 + PostgreSQL 16 (hoặc Docker), HTTPS (reverse proxy Nginx/Caddy), tên miền.
- Đặt `APP_URL=https://ten-mien`, cập nhật Redirect URI trong Google Cloud.
- `npm ci && npm run build && npm run db:migrate`, chạy `npm run start` và `npm run worker` bằng pm2/systemd (hoặc Docker Compose).
- Cookie phiên tự bật `Secure` khi `APP_URL` là https.
- Sao lưu: job "Backup database (JSON)" + nên chạy thêm `pg_dump` định kỳ:
  ```bash
  pg_dump -Fc -U studioos studioos > studioos-$(date +%F).dump
  ```
  Khôi phục toàn bộ: `pg_restore -c -U studioos -d studioos file.dump`.
- Đổi `TOKEN_ENCRYPTION_KEY` sẽ làm token OAuth cũ không giải mã được → phải kết nối lại.

## 7. Bảo mật đã áp dụng

- Không hardcode khóa; mọi secret đọc từ biến môi trường phía server (`lib/env.ts`), không gửi ra client.
- Token OAuth mã hóa AES-256-GCM (`lib/crypto.ts`), lưu `refresh_token` để làm mới; trạng thái `EXPIRED/REVOKED/ERROR` khi lỗi; có thu hồi.
- RBAC kiểm tra trên mọi API (`requireApi(permission)`), phạm vi kênh cho vai trò không phải Admin/Manager (`lib/scope.ts`).
- zod validate mọi input; bộ lọc API chỉ nhận trường trong whitelist.
- Rate limit đăng nhập (10/15 phút/IP), sync, AI, gửi bình luận, tự động hóa.
- Audit log cho đăng nhập, tạo/sửa/xóa, OAuth, đồng bộ, backup, gửi bình luận.
- CSV chống formula injection; header bảo mật (X-Frame-Options, nosniff, Referrer-Policy).
- Hành động công khai (gửi phản hồi bình luận) cần duyệt + xác nhận; tự động hóa không đăng video, không sửa metadata, không trả lời bình luận.
- Backup không chứa token OAuth; khôi phục chỉ vào đúng workspace và không ghi đè.

## 8. Lệnh hữu ích

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Chạy web chế độ dev |
| `npm run worker` | Chạy worker tự động hóa |
| `npm run build` / `npm run start` | Build & chạy production |
| `npm run db:migrate` | Áp dụng migration |
| `npm run db:seed` | Seed dữ liệu chính thức (idempotent) |
| `npm run db:seed:demo` | Tạo lại workspace DEMO (`-- --reset` để xóa) |
| `npm run user:password -- email` | Đặt mật khẩu |
| `npm test` | Unit test (lịch đăng, DST, YPP, mã hóa, CSV…) |
| `npm run typecheck` | Kiểm tra TypeScript |

Tài liệu thêm: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
