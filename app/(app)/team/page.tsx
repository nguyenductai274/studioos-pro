import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadChannels } from "@/lib/metrics";
import { getSettings } from "@/lib/settings";
import { isChannelScoped, MATRIX, ROLE_LABELS } from "@/lib/rbac";
import { fmt } from "@/lib/time";
import { Card, PageHeader, SectionTitle, Table, Td, Th } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";
import { AssignGrid } from "@/components/AssignGrid";

const PERMS: [string, string][] = [["channels.manage", "Quản lý kênh"], ["content.edit", "Sửa nội dung"], ["comments.reply", "Duyệt/gửi bình luận"], ["revenue.view", "Xem doanh thu"], ["revenue.manage", "Sửa doanh thu"], ["oauth.manage", "Kết nối OAuth"], ["automation.manage", "Tự động hóa"], ["users.manage", "Quản lý nhân sự"], ["settings.manage", "Cài đặt"], ["audit.view", "Xem audit log"], ["sensitive.view", "Xem dữ liệu nhạy cảm"]];

export default async function TeamPage() {
  const ctx = await requirePage();
  const settings = await getSettings(ctx.workspace.id);
  const canUsers = ctx.can("users.manage");
  const [users, assigns, logs, channels] = await Promise.all([
    prisma.user.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, role: true, team: true, department: true, active: true, lastLoginAt: true } }),
    prisma.channelAssignment.findMany({ where: { channel: { workspaceId: ctx.workspace.id } } }),
    ctx.can("audit.view") ? prisma.auditLog.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 150 }) : Promise.resolve([]),
    loadChannels(ctx),
  ]);
  return (
    <div>
      <PageHeader title="Quản lý nhân sự" subtitle="Phân quyền được kiểm tra ở backend cho mọi API. Vai trò ngoài Super Admin/Manager chỉ thấy các kênh được phân công." />
      {canUsers ? (
        <ResourceManager resource="user" createLabel="Thêm thành viên" fields={[
          { name: "name", label: "Họ tên", required: true }, { name: "email", label: "Email đăng nhập", required: true },
          { name: "role", label: "Vai trò", type: "select", required: true, default: "VIEWER", options: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })) },
          { name: "team", label: "Team" }, { name: "department", label: "Phòng" }, { name: "active", label: "Đang hoạt động", type: "bool", default: true },
          { name: "password", label: "Mật khẩu (≥10 ký tự; để trống nếu không đổi)", type: "password" },
        ]} />
      ) : (
        <Table><thead><tr><Th>Họ tên</Th><Th>Vai trò</Th><Th>Team</Th><Th>Phòng</Th></tr></thead><tbody>{users.map((u) => <tr key={u.id}><Td>{u.name}</Td><Td>{ROLE_LABELS[u.role]}</Td><Td>{u.team}</Td><Td>{u.department}</Td></tr>)}</tbody></Table>
      )}
      <SectionTitle>Phân công kênh</SectionTitle>
      <AssignGrid canEdit={canUsers && !ctx.workspace.isDemo} users={users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, role: ROLE_LABELS[u.role], scoped: isChannelScoped(u.role) }))}
        channels={channels.map((c) => ({ id: c.id, code: c.code, color: c.color, name: c.displayName }))} initial={assigns.map((a) => `${a.userId}:${a.channelId}`)} />
      <SectionTitle>Ma trận quyền</SectionTitle>
      <Table><thead><tr><Th>Quyền</Th>{Object.values(ROLE_LABELS).map((l) => <Th key={l} className="text-center text-[11px]">{l}</Th>)}</tr></thead>
        <tbody>{PERMS.map(([p, label]) => <tr key={p}><Td>{label}</Td>{Object.keys(ROLE_LABELS).map((r) => { const m = MATRIX[r as keyof typeof MATRIX]; const ok = m === "*" || (m as string[]).includes(p); return <Td key={r} className="text-center">{ok ? "✓" : <span className="text-muted">—</span>}</Td>; })}</tr>)}</tbody></Table>
      {ctx.can("audit.view") && (<>
        <SectionTitle>Audit log (150 gần nhất)</SectionTitle>
        <Card className="max-h-[420px] overflow-auto p-0">
          <Table><thead><tr><Th>Thời gian</Th><Th>Người</Th><Th>Hành động</Th><Th>Đối tượng</Th><Th>IP</Th></tr></thead>
            <tbody>{logs.map((l) => <tr key={l.id}><Td className="whitespace-nowrap font-mono text-xs">{fmt(l.createdAt, settings.displayTimezone)}</Td><Td className="text-xs">{l.userEmail ? (ctx.stealth ? "•••@•••" : l.userEmail) : "hệ thống"}</Td><Td className="font-mono text-xs">{l.action}</Td><Td className="text-xs">{l.entity} {l.entityId ? <span className="text-muted">{l.entityId.slice(0, 10)}</span> : null}</Td><Td className="font-mono text-xs text-muted">{l.ip}</Td></tr>)}</tbody></Table>
        </Card>
      </>)}
    </div>
  );
}
