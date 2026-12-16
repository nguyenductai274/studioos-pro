// Preset ngách + các bước của Xưởng sản xuất. Mỗi bước chỉ nhận context cần thiết (tiết kiệm token).

export type Preset = {
  key: string;
  name: string;
  format: "LONG" | "SHORT";
  durationMin: number;
  scenes: number;
  style: string;
  voice: string;
  visual: string;
};

export const VIDEO_DEFAULTS = { width: 1920, height: 1080, aspect: "16:9", fps: 30 };

export const PRESETS: Preset[] = [
  {
    key: "unreal_wildlife",
    name: "Unreal Wildlife",
    format: "LONG",
    durationMin: 10,
    scenes: 30,
    style: "Phim tài liệu thiên nhiên điện ảnh, cảnh quay Unreal Engine siêu thực, kể chuyện cảm xúc về hành vi động vật.",
    voice: "Giọng dẫn tài liệu trầm, chậm, truyền cảm.",
    visual: "Photoreal Unreal Engine 5, ánh sáng điện ảnh, ống kính tele, độ sâu trường ảnh nông, 16:9.",
  },
  {
    key: "unreal_news",
    name: "Unreal báo đài",
    format: "LONG",
    durationMin: 10,
    scenes: 30,
    style: "Bản tin/phóng sự giả tưởng phong cách báo đài, giả thuyết khoa học 'What if', cấu trúc mở đầu gây tò mò – diễn biến – kết luận. Ghi rõ đây là kịch bản giả định, không trình bày như tin thật.",
    voice: "Giọng phát thanh viên rõ ràng, nhịp vừa.",
    visual: "Đồ họa bản tin + cảnh dựng Unreal Engine, lower-third, bản đồ, mô phỏng thảm họa/vũ trụ.",
  },
  {
    key: "history_sleep",
    name: "History Sleep",
    format: "LONG",
    durationMin: 60,
    scenes: 40,
    style: "Kể chuyện lịch sử nhẹ nhàng để thư giãn và dễ ngủ, nhịp rất chậm, nhiều chi tiết đời sống thường nhật, không có cao trào giật gân.",
    voice: "Giọng đọc trầm ấm, chậm, đều, nhiều khoảng lặng.",
    visual: "Tranh minh họa/ảnh tái hiện lịch sử tông ấm, chuyển động chậm (Ken Burns), ánh nến.",
  },
  {
    key: "english_learning",
    name: "English Learning – Real Life English Talk",
    format: "LONG",
    durationMin: 20,
    scenes: 20,
    style: "Hội thoại tiếng Anh đời sống trình độ A1-A2, câu ngắn, từ vựng thông dụng, có lặp lại và giải thích nhẹ. Video 3D nhân vật.",
    voice: "Giọng bản ngữ rõ, chậm, thân thiện; 2 nhân vật đối thoại.",
    visual: "Nhân vật 3D phong cách hoạt hình, bối cảnh đời thường (quán cà phê, siêu thị, sân bay), phụ đề lớn dễ đọc.",
  },
  {
    key: "space_doc",
    name: "Space Documentary",
    format: "LONG",
    durationMin: 15,
    scenes: 35,
    style: "Phim tài liệu vũ trụ chính xác khoa học, nêu nguồn, phân biệt rõ dữ kiện và giả thuyết.",
    voice: "Giọng dẫn tài liệu trầm, kỳ vĩ.",
    visual: "CGI vũ trụ chân thực, tinh vân, hành tinh, tỷ lệ kích thước, 16:9.",
  },
  {
    key: "shorts",
    name: "YouTube Shorts",
    format: "SHORT",
    durationMin: 1,
    scenes: 8,
    style: "Hook trong 1-2 giây đầu, 1 ý chính, nhịp nhanh, kết thúc gợi xem lại/loop.",
    voice: "Giọng năng lượng, nhanh.",
    visual: "Dọc 9:16 (1080x1920), chữ lớn trên màn hình, cắt cảnh 1-2 giây.",
  },
];

export type StepKey =
  | "ideas" | "research" | "outline" | "script" | "scenes" | "storyboard" | "imagePrompts" | "videoPrompts"
  | "voiceover" | "subtitle" | "thumbnailPrompt" | "seoTitle" | "description" | "tags" | "hashtags" | "pinnedComment" | "checklist";

export type Step = { key: StepKey; label: string; uses: StepKey[]; task: string; projectField?: string; tool: string };

export const STEPS: Step[] = [
  { key: "ideas", label: "1. Danh sách ý tưởng", uses: [], tool: "ChatGPT", task: "Đề xuất 10 ý tưởng video khác biệt cho chủ đề. Mỗi ý tưởng: tiêu đề làm việc, góc nhìn độc đáo, vì sao người xem quan tâm. Không sao chép nội dung kênh khác." },
  { key: "research", label: "2. Research brief", uses: ["ideas"], tool: "Claude", task: "Viết research brief: dữ kiện chính (ghi rõ mức độ chắc chắn), thuật ngữ, các điểm dễ sai, câu hỏi cần kiểm chứng, nguồn nên tra cứu. Đánh dấu [CẦN KIỂM CHỨNG] với dữ kiện chưa chắc." },
  { key: "outline", label: "3. Outline", uses: ["research"], tool: "Claude", task: "Lập dàn ý chi tiết theo thời lượng: hook, các phần chính kèm thời lượng ước tính, chuyển cảnh, kết." },
  { key: "script", label: "4. Kịch bản hoàn chỉnh", uses: ["outline", "research"], projectField: "script", tool: "Claude", task: "Viết kịch bản hoàn chỉnh đúng thời lượng (~140 từ/phút giọng đọc). Văn phong theo preset. Chỉ xuất lời dẫn + ghi chú cảnh trong [ ]." },
  { key: "scenes", label: "5. Scene list", uses: ["script"], tool: "Claude", task: "Chia kịch bản thành danh sách cảnh đánh số: thời lượng, nội dung lời dẫn tương ứng, mô tả hình ảnh." },
  { key: "storyboard", label: "6. Storyboard", uses: ["scenes"], tool: "Gemini", task: "Storyboard dạng bảng: cảnh, góc máy, chuyển động camera, ánh sáng, ghi chú dựng." },
  { key: "imagePrompts", label: "7. Prompt ảnh theo cảnh", uses: ["scenes"], projectField: "imagePrompts", tool: "Midjourney", task: "Viết prompt ảnh tiếng Anh cho từng cảnh (Midjourney/Google Flow), nhất quán nhân vật và phong cách, kèm --ar 16:9 nếu là video ngang." },
  { key: "videoPrompts", label: "8. Prompt video theo cảnh", uses: ["scenes"], projectField: "videoPrompts", tool: "Google Flow", task: "Viết prompt video tiếng Anh cho từng cảnh (Google Flow): chủ thể, hành động, chuyển động camera, thời lượng 5-8 giây, ánh sáng, phong cách." },
  { key: "voiceover", label: "9. Voice-over script", uses: ["script"], projectField: "voice", tool: "GenMax", task: "Chuyển kịch bản thành bản đọc voice-over sạch: bỏ ghi chú cảnh, thêm dấu ngắt (…) và chỉ dẫn nhấn giọng trong { }." },
  { key: "subtitle", label: "10. Subtitle (SRT)", uses: ["voiceover"], projectField: "subtitle", tool: "CapCut", task: "Tạo phụ đề SRT ước lượng thời gian theo ~2.3 từ/giây, mỗi dòng ≤ 42 ký tự. Ghi chú: cần căn chỉnh lại sau khi có voice thật." },
  { key: "thumbnailPrompt", label: "11. Prompt thumbnail", uses: ["outline"], projectField: "thumbnailPrompt", tool: "Midjourney", task: "Đề xuất 3 concept thumbnail (A/B/C): bố cục, chủ thể, màu, chữ trên ảnh ≤ 4 từ, và prompt Midjourney cho mỗi concept." },
  { key: "seoTitle", label: "12. SEO title", uses: ["outline"], projectField: "seoTitle", tool: "ChatGPT", task: "Đề xuất 8 tiêu đề SEO ≤ 70 ký tự, có từ khóa chính, không clickbait sai sự thật. Đánh dấu phương án khuyến nghị." },
  { key: "description", label: "13. Description", uses: ["outline"], projectField: "description", tool: "ChatGPT", task: "Viết description: 2 dòng đầu hấp dẫn chứa từ khóa, tóm tắt, chapters (timestamps ước tính), lời kêu gọi đăng ký, ghi chú nội dung có dùng AI nếu áp dụng." },
  { key: "tags", label: "14. Tags", uses: ["outline"], projectField: "tags", tool: "ChatGPT", task: "Danh sách tags phân tách dấu phẩy, tổng ≤ 500 ký tự, từ khóa chính trước." },
  { key: "hashtags", label: "15. Hashtags", uses: ["outline"], projectField: "hashtags", tool: "ChatGPT", task: "3-5 hashtag liên quan." },
  { key: "pinnedComment", label: "16. Pinned comment", uses: ["outline"], projectField: "pinnedComment", tool: "ChatGPT", task: "Viết 1 bình luận ghim khơi gợi thảo luận thật (câu hỏi mở), không mồi tương tác giả." },
  { key: "checklist", label: "17. Checklist trước xuất bản", uses: ["script"], tool: "Claude", task: "Rà soát kịch bản: dữ kiện cần kiểm chứng, rủi ro bản quyền/reused content, yêu cầu khai báo nội dung tổng hợp bằng AI, điểm cần sửa. Không kết luận 'chắc chắn không vi phạm'." },
];

export type ProductionInput = {
  topic: string;
  channelName: string;
  language: string;
  market: string;
  durationMin: number;
  preset: Preset;
  channelConfig?: Record<string, unknown> | null;
  mainKeyword?: string | null;
};

export const SYSTEM_PROMPT = `Bạn là trợ lý sản xuất nội dung YouTube chuyên nghiệp cho hệ thống StudioOS Pro.
Nguyên tắc: nội dung nguyên bản, không sao chép kịch bản/tài nguyên của kênh khác; phân biệt rõ dữ kiện và suy luận; đánh dấu [CẦN KIỂM CHỨNG] với thông tin chưa chắc chắn; tuân thủ chính sách YouTube; không đảm bảo kết quả kiếm tiền hay bản quyền.
Trả lời trực tiếp phần được yêu cầu, không mở đầu xã giao.`;

export function buildStepPrompt(step: Step, input: ProductionInput, outputs: Partial<Record<StepKey, string>>): string {
  const ctx = step.uses
    .filter((k) => outputs[k])
    .map((k) => `### ${STEPS.find((s) => s.key === k)!.label}\n${truncate(outputs[k]!, 12000)}`)
    .join("\n\n");
  const cfg = input.channelConfig ? Object.entries(input.channelConfig).filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join("\n") : "";
  return `## Bối cảnh
- Kênh: ${input.channelName}
- Chủ đề: ${input.topic}
- Ngôn ngữ nội dung: ${input.language}
- Thị trường: ${input.market}
- Định dạng: ${input.preset.name} (${input.preset.format === "SHORT" ? "Shorts 9:16" : `${VIDEO_DEFAULTS.width}x${VIDEO_DEFAULTS.height}, ${VIDEO_DEFAULTS.aspect}, ${VIDEO_DEFAULTS.fps}fps`})
- Thời lượng mục tiêu: ${input.durationMin} phút, khoảng ${input.preset.scenes} cảnh
- Phong cách: ${input.preset.style}
- Giọng đọc: ${input.preset.voice}
- Hình ảnh: ${input.preset.visual}${input.mainKeyword ? `\n- Từ khóa chính: ${input.mainKeyword}` : ""}${cfg ? `\n## Cấu hình riêng của kênh\n${cfg}` : ""}
${ctx ? `\n## Đầu ra các bước trước\n${ctx}\n` : ""}
## Nhiệm vụ: ${step.label}
${step.task}
Viết bằng ${input.language} (prompt hình ảnh/video viết tiếng Anh).`;
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n) + "\n…[đã rút gọn]" : s;
}

export const AI_TOOLS = [
  { name: "Claude Max", vendor: "Anthropic", url: "https://claude.ai", strengths: "Nghiên cứu chủ đề; phân tích cấu trúc nội dung; viết kịch bản dài; quản lý quy trình; kiểm tra logic kịch bản", apiProvider: "anthropic", hasApi: true, notes: "Gói Claude Max không bao gồm API. Tích hợp tự động dùng ANTHROPIC_API_KEY riêng (Claude Console)." },
  { name: "ChatGPT Plus / Codex Plus", vendor: "OpenAI", url: "https://chatgpt.com", strengths: "Brainstorm ý tưởng; tạo prompt; tối ưu SEO; viết công cụ tự động hóa; kiểm tra chất lượng đầu ra", hasApi: false, notes: "Gói Plus không bao gồm API — dùng Copy prompt / Dán kết quả." },
  { name: "Gemini Ultra", vendor: "Google", url: "https://gemini.google.com", strengths: "Nghiên cứu đa phương tiện; phân tích video tham khảo; hỗ trợ storyboard; tạo prompt cho Google Flow", hasApi: false },
  { name: "Google Antigravity", vendor: "Google", url: "https://antigravity.google", strengths: "Lập trình/tự động hóa có agent", hasApi: false },
  { name: "Google Flow", vendor: "Google", url: "https://labs.google/fx/tools/flow", strengths: "Tạo hình ảnh và video", hasApi: false },
  { name: "Midjourney", vendor: "Midjourney", url: "https://www.midjourney.com", strengths: "Tạo hình ảnh, concept và thumbnail", hasApi: false },
  { name: "GenMax", vendor: "GenMax", url: null, strengths: "Tạo voice over", hasApi: false },
  { name: "Muse", vendor: null, url: null, strengths: "Quản lý tài nguyên hình ảnh/video/âm nhạc và giấy phép", hasApi: false },
  { name: "Flow Music", vendor: "Google", url: null, strengths: "Tạo/quản lý nhạc nền và giấy phép", hasApi: false },
  { name: "Artgrid", vendor: "Artlist", url: "https://artgrid.io", strengths: "Footage có giấy phép — lưu license trong Thư viện tài nguyên", hasApi: false },
  { name: "CapCut", vendor: "ByteDance", url: "https://www.capcut.com", strengths: "Dựng video, subtitle, hậu kỳ", hasApi: false },
];
