import { requirePage } from "@/lib/auth";
import { env } from "@/lib/env";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";
import { TrendFetch } from "@/components/TrendFetch";

export default async function TrendsPage() {
  const ctx = await requirePage();
  const can = ctx.can("content.edit") && !ctx.workspace.isDemo;
  return (
    <div>
      <PageHeader title="Nghiên cứu xu hướng" subtitle="Dữ liệu thật từ YouTube Data API (search theo lượt xem, mostPopular theo quốc gia) + ghi chú thủ công. Không có số liệu tìm kiếm (search volume) chính thức từ YouTube — đừng coi views là volume." />
      <Card className="mb-4">
        {env.youtubeApiKey ? (can ? <TrendFetch /> : <span className="text-xs text-muted">Bạn chỉ có quyền xem.</span>) : <span className="text-xs text-amber-500">Chưa cấu hình YOUTUBE_API_KEY — chỉ nhập xu hướng thủ công.</span>}
      </Card>
      <SectionTitle>Kho xu hướng</SectionTitle>
      <ResourceManager resource="trendItem" canWrite={ctx.can("content.edit")} createLabel="Thêm thủ công" filters={[{ name: "source", label: "Nguồn", options: [{ value: "MANUAL", label: "Thủ công" }, { value: "YT_SEARCH", label: "YouTube search" }, { value: "YT_MOST_POPULAR", label: "Most popular" }] }]} fields={[
        { name: "title", label: "Tiêu đề / chủ đề", required: true }, { name: "keyword", label: "Từ khóa" }, { name: "url", label: "URL", type: "url" },
        { name: "channelTitle", label: "Kênh" }, { name: "viewCount", label: "Views", type: "number" }, { name: "source", label: "Nguồn", type: "select", default: "MANUAL", options: [{ value: "MANUAL", label: "Thủ công" }, { value: "YT_SEARCH", label: "YouTube search" }, { value: "YT_MOST_POPULAR", label: "Most popular" }] },
        { name: "notes", label: "Ghi chú / ý tưởng áp dụng", type: "textarea" },
      ]} />
    </div>
  );
}
