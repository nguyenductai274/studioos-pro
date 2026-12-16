"use client";
import { useMemo, useState } from "react";
import { seoScore } from "@/lib/seo";
import { Badge, inputCls, Progress } from "./ui";

export function TitleChecker() {
  const [title, setTitle] = useState(""); const [kw, setKw] = useState(""); const [desc, setDesc] = useState(""); const [tags, setTags] = useState("");
  const r = useMemo(() => seoScore(title, kw, desc, tags), [title, kw, desc, tags]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        <input className={inputCls} placeholder="Tiêu đề" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className={inputCls} placeholder="Từ khóa chính" value={kw} onChange={(e) => setKw(e.target.value)} />
        <textarea className={inputCls + " min-h-[90px]"} placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <input className={inputCls} placeholder="Tags, cách nhau dấu phẩy" value={tags} onChange={(e) => setTags(e.target.value)} />
      </div>
      <div>
        <div className="flex items-center gap-2"><span className="font-mono text-3xl font-bold">{r.score}</span><span className="text-muted">/100</span><Badge>Điểm nội bộ — không phải điểm chính thức của YouTube</Badge></div>
        <div className="my-2"><Progress value={r.score} /></div>
        <ul className="list-disc space-y-1 pl-5 text-sm">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        <div className="mt-3 rounded-lg border border-line p-3">
          <div className="text-[11px] text-muted">Xem trước (desktop ~70 ký tự / mobile ~50 ký tự)</div>
          <div className="mt-1 font-semibold">{[...title].slice(0, 70).join("")}{[...title].length > 70 ? "…" : ""}</div>
          <div className="text-sm">{[...title].slice(0, 50).join("")}{[...title].length > 50 ? "…" : ""}</div>
        </div>
      </div>
    </div>
  );
}
