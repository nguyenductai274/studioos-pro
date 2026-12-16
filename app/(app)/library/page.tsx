import { requirePage } from "@/lib/auth";
import { loadChannels } from "@/lib/metrics";
import { PageHeader, SectionTitle } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";

const TYPES: [string, string][] = [["SCRIPT", "Kịch bản"], ["PROMPT", "Prompt"], ["IMAGE", "Hình ảnh"], ["VIDEO", "Video"], ["THUMBNAIL", "Thumbnail"], ["VOICE", "Giọng đọc"], ["MUSIC", "Nhạc nền"], ["SFX", "Hiệu ứng âm thanh"], ["LOGO", "Logo"], ["WATERMARK", "Watermark"], ["CHARACTER_3D", "Nhân vật 3D"], ["SEO_TEMPLATE", "Mẫu SEO"], ["VIDEO_TEMPLATE", "Mẫu video"], ["ARTGRID", "Artgrid"], ["LICENSE", "Giấy phép/bản quyền"]];

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const channels = await loadChannels(ctx);
  const opts = TYPES.map(([value, label]) => ({ value, label }));
  return (
    <div>
      <PageHeader title="Thư viện tài nguyên" subtitle="Lưu liên kết/ghi chú tài nguyên (file thật nằm trên Drive/Artgrid/kho lưu trữ của bạn). Ghi rõ nguồn và giấy phép để tránh vi phạm bản quyền." />
      <ResourceManager resource="asset" canWrite={ctx.can("content.edit")} createLabel="Thêm tài nguyên" channels={channels.map((c) => ({ id: c.id, name: c.displayName, code: c.code, color: c.color }))}
        initialQuery={sp.type ? { type: sp.type } : undefined} filters={[{ name: "type", label: "Loại", options: opts }]} fields={[
        { name: "type", label: "Loại", type: "select", required: true, options: opts }, { name: "name", label: "Tên", required: true }, { name: "url", label: "Liên kết", type: "url" },
        { name: "channelId", label: "Kênh", type: "channel" }, { name: "tags", label: "Tags", type: "tags" }, { name: "source", label: "Nguồn" }, { name: "license", label: "Giấy phép" },
        { name: "licenseUrl", label: "Link giấy phép", type: "url" }, { name: "content", label: "Nội dung (prompt/kịch bản/mẫu)", type: "textarea" }, { name: "notes", label: "Ghi chú", type: "textarea" },
      ]} />
      <SectionTitle>Thư viện nhạc theo kênh</SectionTitle>
      <ResourceManager resource="musicLibrary" canWrite={ctx.can("channels.manage")} createLabel="Thêm thư viện nhạc" fields={[{ name: "name", label: "Tên", required: true }, { name: "url", label: "URL (Google Sheet…)", type: "url" }, { name: "notes", label: "Ghi chú", type: "textarea" }]} />
    </div>
  );
}
