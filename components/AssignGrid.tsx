"use client";
import { useState } from "react";
import { api, useToast } from "./client";
import { ChannelDot, Table, Td, Th } from "./ui";

export function AssignGrid({ users, channels, initial, canEdit }: { users: { id: string; name: string; role: string; scoped: boolean }[]; channels: { id: string; code: string; color: string; name: string }[]; initial: string[]; canEdit: boolean }) {
  const [set, setSet] = useState(new Set(initial));
  const toast = useToast();
  const toggle = async (u: string, c: string) => {
    const key = `${u}:${c}`; const on = !set.has(key);
    try { const r = await api<{ message: string }>("/api/team/assign", "POST", { userId: u, channelId: c, on }); const n = new Set(set); if (on) n.add(key); else n.delete(key); setSet(n); toast(r.message, "ok"); } catch (e) { toast((e as Error).message, "err"); }
  };
  return (
    <Table>
      <thead><tr><Th>Thành viên</Th>{channels.map((c) => <Th key={c.id} className="text-center" ><span title={c.name} className="inline-flex"><ChannelDot code={c.code} color={c.color} size={20} /></span></Th>)}</tr></thead>
      <tbody>{users.map((u) => (
        <tr key={u.id}><Td><b>{u.name}</b> <span className="text-xs text-muted">{u.role}</span>{!u.scoped && <span className="ml-1 text-[10px] text-muted">(thấy mọi kênh)</span>}</Td>
          {channels.map((c) => <Td key={c.id} className="text-center"><input type="checkbox" aria-label={`${u.name} – ${c.name}`} disabled={!canEdit} checked={set.has(`${u.id}:${c.id}`)} onChange={() => toggle(u.id, c.id)} /></Td>)}</tr>
      ))}</tbody>
    </Table>
  );
}
