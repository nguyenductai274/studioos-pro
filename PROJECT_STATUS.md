# PROJECT STATUS — STUDIOOS PRO

Cập nhật: 16/12/2026. Tài liệu này ghi **đúng** những gì đã kiểm thử và những gì chưa thể kiểm thử. Không có chức năng nào được ghi "hoàn thành" nếu chưa chạy thử.

## Môi trường đã kiểm thử
- Linux container, Node 22, PostgreSQL 16 local, Chromium (Playwright) để chụp màn hình và bắt lỗi console.
- **Không có** khóa YouTube API, Google OAuth client, Anthropic API key, Telegram/SMTP trong môi trường build → mọi lệnh gọi ra các dịch vụ này **chưa được chạy với dữ liệu thật**.
- Chưa chạy thử trực tiếp trên Windows (hướng dẫn Windows trong README dựa trên các lệnh npm/Prisma tiêu chuẩn đa nền tảng).

## Đã kiểm thử và hoạt động
| Hạng mục | Cách kiểm thử |
|---|---|
| Migration + seed 8 kênh chính thức (idempotent, chạy 2 lần không trùng/ghi đè) | Prisma migrate + seed, đếm bản ghi |
| Sinh lịch đăng: mỗi 2 ngày (giữ pha từ ngày bắt đầu), Thứ 2 + Thứ 6, DST Mỹ/VN, không ghi đè lịch tay | 5 unit test + kiểm tra 296 slot / 60 ngày trên lịch |
| Đối chiếu slot: đúng hạn / trễ / không thấy / chưa xác minh / đã lên lịch | Unit test `matchSlots` |
| Đăng nhập, phiên JWT, rate limit, đăng xuất | curl + Playwright |
| Phân quyền: Scriptwriter chỉ thấy kênh được giao; bị chặn trang/API kênh khác (404), doanh thu, nhân sự, cài đặt, tự động hóa | Tạo user thử, gọi API/trang |
| **Lỗi phân quyền đã phát hiện & sửa**: tham số `id` từng ghi đè phạm vi kênh (`channelWhere`) | Kiểm thử lại sau sửa: 404 đúng |
| Bộ lọc API CRUD chỉ nhận trường whitelist (chặn `f_workspaceId`) | curl |
| Tất cả 20 trang + Thông báo render không lỗi console (dark, light, mobile) | Playwright, bản dev và production |
| Stealth Mode: không lộ tên kênh, Channel ID, brand, email trong HTML/payload của 22 trang + API + báo cáo TXT/Excel (bản production) | grep nội dung phản hồi |
| Kanban/Table/Template, dự án, checklist + khóa phê duyệt | Thao tác trên UI ở các phiên trước |
| Cài đặt "Checklist cần Reviewer/Manager duyệt": bật → EDITOR bị chặn (403); tắt → EDITOR duyệt được | curl với user EDITOR tạm (đã xóa) |
| YPP: nhập số liệu tab Kiếm tiền (validate, chuỗi rỗng → null), ETA, điều kiện subs VÀ (giờ HOẶC Shorts) | curl + unit test |
| Doanh thu & Chi phí: thêm chi phí, lợi nhuận âm, ROI, quy đổi USD/VND, validate tỷ giá | curl + ảnh chụp |
| Bình luận: chặn gửi khi chưa duyệt / chưa có nội dung / chưa OAuth; duyệt; mẫu phản hồi | curl với bình luận thử (đã xóa) |
| Báo cáo ngày: JSON / TXT / CSV / Excel; theo phạm vi quyền | curl, mở file Excel |
| Tự động hóa: chạy thật 9/11 job (báo cáo, quota, backup, sinh lịch, trễ lịch, ngừng đăng, YPP, video tăng mạnh, OAuth), chạy thử dry-run, validate cron, chặn quyền | curl + lịch sử chạy |
| Worker node-cron kích hoạt đúng lịch (job chạy mỗi phút) | Chạy worker 80 giây, kiểm tra AutomationRun |
| Backup JSON (không chứa token), khôi phục gộp (chèn đúng 1 bản ghi đã xóa), chặn file của workspace khác, dry-run | curl |
| Workspace DEMO tách biệt, nhãn rõ "giả lập", chặn đồng bộ | seed-demo + Playwright |
| Mã hóa token AES-256-GCM, chống sửa đổi; CSV chống formula injection; định dạng tiền âm | Unit test (12/12 pass) |
| `next build` production | Thành công |
| Docker image build + container web (migrate deploy, seed, login, health) + worker | Build và chạy với DB trống |

## Đã viết nhưng CHƯA kiểm thử với dịch vụ thật (cần khóa/tài khoản của bạn)
| Chức năng | Cần gì để kiểm thử |
|---|---|
| Đồng bộ YouTube Data API (thống kê, video, snapshot ngày) | `YOUTUBE_API_KEY` |
| OAuth từng kênh: chuyển hướng Google, đổi code, **xác minh Channel ID khớp**, lưu token mã hóa, refresh, thu hồi | `GOOGLE_CLIENT_ID/SECRET` + đăng nhập Google của chủ kênh. (Đã kiểm: URL ủy quyền đúng scopes, state sai → từ chối) |
| YouTube Analytics (watch time, doanh thu ước tính, traffic, quốc gia) | OAuth đã kết nối; doanh thu chỉ có với kênh đã bật kiếm tiền |
| Đồng bộ & gửi phản hồi bình luận (`comments.insert`) | OAuth với scope `youtube.force-ssl` |
| Đối thủ (tra Channel ID theo handle/tên, video gần nhất, tốc độ view), xu hướng | `YOUTUBE_API_KEY` |
| Claude API: Xưởng sản xuất, AI queue, nháp/dịch bình luận, báo cáo thị trường | `ANTHROPIC_API_KEY` (gói Claude Max/Pro không bao gồm API) |
| Telegram / Email | Bot token + chat id / SMTP |

Khi chưa cấu hình, các chức năng trên báo lỗi rõ ràng (vd "Cần YOUTUBE_API_KEY…") và dữ liệu hiển thị **N/A** — không có số liệu giả.

## Giới hạn đã biết
- **Ngưỡng YPP** lấy theo mô tả công khai (1.000 subs + 4.000 giờ / 10M Shorts; mở rộng 500 subs + 3 video + 3.000 giờ / 3M Shorts) — **chưa xác minh trực tuyến** từ máy chủ này (trang hỗ trợ Google bị chặn trong môi trường build). Có thể sửa trong Cài đặt và ghi đè theo kênh.
- Giờ xem công khai hợp lệ và lượt xem Shorts hợp lệ **không có trong API** → phải nhập tay từ YouTube Studio › Kiếm tiền.
- Nhận diện Shorts là **ước tính** theo thời lượng ≤ 3 phút (API không có cờ Shorts).
- Phân loại cảm xúc bình luận là heuristic từ khóa nội bộ (không phải AI) — có thể sai.
- Điểm SEO là **điểm nội bộ**, không phải điểm của YouTube.
- Retention/CTR theo từng video chưa được truy vấn (cần Analytics theo dimension video) — hiển thị ghi chú thay vì số.
- **Tiếng Anh**: nút VI/EN dịch thanh điều hướng và thanh trên cùng; nội dung các trang hiện chủ yếu là tiếng Việt.
- Kênh 05 "もしも - What IF": ngôn ngữ ghi "Japanese (cần xác nhận)" theo dữ liệu gốc.
- Rate limit lưu trong bộ nhớ của tiến trình (đủ cho 1 instance; nhiều instance cần Redis).
- Stealth Mode che tên/ID kênh, avatar, handle, brand, link, Video ID, email, doanh thu (tùy chọn); **tiêu đề video** trong một số thông báo vẫn hiển thị.
- Docker: image dùng `node:22-bookworm` (bản đầy đủ). Trong môi trường build, cần proxy nội bộ nên đã build bằng bản Dockerfile có thêm chứng chỉ proxy; Dockerfile trong repo là bản chuẩn không có phần đó.
- Cảnh báo build vô hại: `jose` báo API Node trong Edge Runtime (phần JWE không dùng tới); Prisma báo `package.json#prisma` sẽ bỏ ở Prisma 7.

## Việc nên làm tiếp
1. Điền `YOUTUBE_API_KEY` → bấm **Sync YouTube** → kiểm tra số liệu từng kênh.
2. Tạo OAuth client → kết nối từng kênh (chọn đúng brand account) → kiểm tra Analytics/doanh thu.
3. Đổi mật khẩu admin, tạo tài khoản cho Team Hải My / Phòng An Phước, phân công kênh.
4. Xác nhận ngưỡng YPP hiện hành trên trang chính thức của YouTube và chỉnh trong Cài đặt.
5. Bật các job tự động hóa cần dùng và chạy `npm run worker` (hoặc Docker Compose).
