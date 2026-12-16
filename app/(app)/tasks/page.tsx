import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { dt } from "@/lib/format";
import { prisma } from "@/lib/db";
import { loadChannels, STAGE_LABEL } from "@/lib/metrics";
import { PUBLISH_CHECKLIST, type ChecklistState } from "@/lib/checklist";
import { Badge, ChannelDot, PageHeader, Progress, SectionTitle, Stat, Table, Td, Th } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage();
  const sp = await searchParams;
  const channels = await loadChannels(ctx);
  const ids = channels.map((c) => c.id);
  const now = new Date();
  const scope = { workspaceId: ctx.workspace.id, ...(ctx.channelScope ? { OR: [{ channelId: { in: ids } }, { channelId: null }] } : {}) };
  const [users, open, overdue, mine, done7, projects] = await Promise.all([
    prisma.user.findMany({ where: { workspaceId: ctx.workspace.id, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.task.count({ where: { ...scope, status: { not: "DONE" } } }),
    prisma.task.count({ where: { ...scope, status: { not: "DONE" }, dueDate: { lt: now } } }),
    prisma.task.count({ where: { ...scope, status: { not: "DONE" }, assigneeId: ctx.user.id } }),
    prisma.task.count({ where: { ...scope, status: "DONE", completedAt: { gte: new Date(now.getTime() - 7 * 86400000) } } }),
    prisma.videoProject.findMany({ where: { channelId: { in: ids }, isTemplate: false, stage: { notIn: ["PUBLISHED", "ANALYZE"] } }, select: { id: true, title: true, stage: true, channelId: true, checklist: true, deadline: true }, orderBy: { deadline: "asc" }, take: 100 }),
  ]);
  const chMap = new Map(channels.map((c) => [c.id, c]));
  return (
    <div>
      <PageHeader title="Công việc & Checklist" subtitle="Giao việc theo kênh/dự án/người phụ trách. Checklist trước khi đăng nằm trong từng dự án video." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Đang mở" value={open} source="Task" /><Stat label="Quá hạn" value={overdue} accent={overdue ? "#eb6263" : undefined} source="Task có hạn < hiện tại" />
        <Stat label="Giao cho tôi" value={mine} source="Task" href="?mine=1" /><Stat label="Hoàn thành 7 ngày" value={done7} accent="#0aac23" source="Task" />
      </div>
      <SectionTitle>Danh sách công việc</SectionTitle>
      <ResourceManager resource="task" canWrite={ctx.can("content.edit")} createLabel="Giao việc" users={users.map((u) => ({ value: u.id, label: u.name }))} channels={channels.map((c) => ({ id: c.id, name: c.displayName, code: c.code, color: c.color }))}
        initialQuery={sp.mine ? { assigneeId: ctx.user.id } : undefined}
        filters={[{ name: "status", label: "Trạng thái", options: [{ value: "TODO", label: "Cần làm" }, { value: "DOING", label: "Đang làm" }, { value: "BLOCKED", label: "Bị chặn" }, { value: "DONE", label: "Xong" }] }, { name: "assigneeId", label: "Người làm", options: users.map((u) => ({ value: u.id, label: u.name })) }]}
        fields={[
          { name: "title", label: "Công việc", required: true },
          { name: "type", label: "Loại", type: "select", default: "OTHER", options: [["SCRIPT", "Kịch bản"], ["EDIT", "Dựng"], ["THUMBNAIL", "Thumbnail"], ["VOICE", "Voice"], ["SEO", "SEO"], ["REVIEW", "Duyệt"], ["UPLOAD", "Đăng"], ["RESEARCH", "Nghiên cứu"], ["OTHER", "Khác"]].map(([value, label]) => ({ value, label })) },
          { name: "status", label: "Trạng thái", type: "select", default: "TODO", options: [{ value: "TODO", label: "Cần làm" }, { value: "DOING", label: "Đang làm" }, { value: "BLOCKED", label: "Bị chặn" }, { value: "DONE", label: "Xong" }] },
          { name: "priority", label: "Ưu tiên", type: "select", default: "2", options: [{ value: "1", label: "Cao" }, { value: "2", label: "Trung bình" }, { value: "3", label: "Thấp" }] },
          { name: "channelId", label: "Kênh", type: "channel" }, { name: "assigneeId", label: "Người làm", type: "user" }, { name: "dueDate", label: "Hạn", type: "datetime" }, { name: "notes", label: "Ghi chú", type: "textarea" },
        ]} />
      <SectionTitle>Checklist trước khi đăng — dự án đang chạy</SectionTitle>
      <Table><thead><tr><Th>Dự án</Th><Th>Kênh</Th><Th>Giai đoạn</Th><Th>Checklist</Th><Th>Hạn</Th></tr></thead>
        <tbody>{projects.map((p) => { const st = (p.checklist ?? {}) as ChecklistState; const done = PUBLISH_CHECKLIST.filter((i) => st[i.key]?.done).length; const ch = p.channelId ? chMap.get(p.channelId) : undefined; return (
          <tr key={p.id}><Td><Link className="hover:underline" href={`/content/${p.id}?tab=checklist`}>{p.title}</Link></Td><Td>{ch && <ChannelDot code={ch.code} color={ch.color} size={20} />}</Td><Td><Badge>{STAGE_LABEL[p.stage]}</Badge></Td>
            <Td className="w-56"><div className="flex items-center gap-2"><Progress value={(done / PUBLISH_CHECKLIST.length) * 100} /><span className="font-mono text-xs">{done}/{PUBLISH_CHECKLIST.length}</span></div></Td>
            <Td className={`font-mono text-xs ${p.deadline && p.deadline < now ? "text-red-500" : ""}`}>{dt(p.deadline)}</Td></tr>); })}</tbody></Table>
    </div>
  );
}
