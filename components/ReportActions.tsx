"use client";
import { CopyButton } from "./client";
import { bcls } from "./ui";

export function ReportActions({ text, day }: { text: string; day: string }) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <CopyButton text={text} label="Sao chép văn bản" />
      <a className={bcls("ghost")} href={`/api/reports/daily?date=${day}&format=xlsx`}>Excel</a>
      <a className={bcls("ghost")} href={`/api/reports/daily?date=${day}&format=csv`}>CSV</a>
      <a className={bcls("ghost")} href={`/api/reports/daily?date=${day}&format=txt`}>TXT</a>
      <button className={bcls("primary")} onClick={() => window.print()}>In / Lưu PDF</button>
    </div>
  );
}
