import { requirePage } from "@/lib/auth";
import { loadChannels } from "@/lib/metrics";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";
import { TitleChecker } from "@/components/TitleChecker";

export default async function SeoPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const channels = await loadChannels(ctx);
  const can = ctx.can("content.edit");
  return (
    <div>
      <PageHeader title="SEO & Từ khóa" subtitle="Kiểm tra tiêu đề/description/tags bằng điểm nội bộ, quản lý bộ từ khóa theo kênh và thử nghiệm A/B tiêu đề, thumbnail. Kết quả A/B ghi tay từ YouTube Studio (Test & Compare)." />
      <Card><TitleChecker /></Card>
      <SectionTitle>Bộ từ khóa</SectionTitle>
      <ResourceManager resource="keyword" canWrite={can} createLabel="Thêm từ khóa" channels={channels.map((c) => ({ id: c.id, name: c.displayName, code: c.code, color: c.color }))}
        filters={[{ name: "kind", label: "Loại", options: [{ value: "MAIN", label: "Chính" }, { value: "SECONDARY", label: "Phụ" }] }]} fields={[
        { name: "term", label: "Từ khóa", required: true }, { name: "kind", label: "Loại", type: "select", default: "MAIN", options: [{ value: "MAIN", label: "Chính" }, { value: "SECONDARY", label: "Phụ" }] },
        { name: "intent", label: "Ý định tìm kiếm" }, { name: "channelId", label: "Kênh", type: "channel" }, { name: "notes", label: "Ghi chú", type: "textarea" },
      ]} />
      <SectionTitle>A/B tiêu đề & thumbnail</SectionTitle>
      <ResourceManager resource="titleVariant" canWrite={can} createLabel="Thêm biến thể" initialQuery={sp.project ? { videoProjectId: sp.project } : undefined}
        filters={[{ name: "kind", label: "Loại", options: [{ value: "TITLE", label: "Tiêu đề" }, { value: "THUMBNAIL", label: "Thumbnail" }] }]} fields={[
        { name: "kind", label: "Loại", type: "select", default: "TITLE", options: [{ value: "TITLE", label: "Tiêu đề" }, { value: "THUMBNAIL", label: "Thumbnail" }] },
        { name: "text", label: "Tiêu đề / mô tả biến thể", required: true }, { name: "imageUrl", label: "Ảnh thumbnail (URL)", type: "url" },
        { name: "internalScore", label: "Điểm nội bộ", type: "number", help: "Tự tính khi lưu" }, { name: "chosen", label: "Được chọn", type: "bool" },
        { name: "result", label: "Kết quả (từ YouTube Studio)", type: "textarea" },
        ...(sp.project ? [{ name: "videoProjectId", label: "Dự án", default: sp.project }] : []),
      ]} />
    </div>
  );
}
