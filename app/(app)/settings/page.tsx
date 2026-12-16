import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { listBackups } from "@/lib/backup";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { SettingsForm } from "@/components/SettingsForm";
import { BackupPanel } from "@/components/BackupPanel";

export default async function SettingsPage() {
  const ctx = await requirePage();
  const settings = await getSettings(ctx.workspace.id);
  const canEdit = ctx.can("settings.manage") && !ctx.workspace.isDemo;
  return (
    <div>
      <PageHeader title="Cài đặt" subtitle={`Workspace: ${ctx.workspace.name}${ctx.workspace.isDemo ? " (DEMO)" : ""}. Giao diện sáng/tối, ngôn ngữ và chế độ Ẩn danh chỉnh ở thanh trên cùng.`} />
      <Card><SettingsForm initial={settings} canEdit={canEdit} /></Card>
      <SectionTitle>Chế độ Ẩn danh (Stealth Mode)</SectionTitle>
      <Card className="text-sm text-muted">Bật bằng nút “Ẩn danh” ở thanh trên. Khi bật: tên kênh hiển thị “Channel #NN”, ẩn avatar, Channel ID, handle, liên kết kênh, Video ID, email và (tùy chọn) doanh thu — áp dụng cả ở API, tooltip và file xuất. Mục đích: chia sẻ màn hình/quay hướng dẫn an toàn. Không dùng để né tránh chính sách của YouTube.</Card>
      {ctx.can("settings.manage") && (<><SectionTitle>Backup & khôi phục</SectionTitle><Card><BackupPanel files={await listBackups()} /></Card></>)}
    </div>
  );
}
