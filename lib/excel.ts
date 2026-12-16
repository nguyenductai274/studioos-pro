import ExcelJS from "exceljs";

export async function toXlsx(sheets: { name: string; rows: Record<string, unknown>[] }[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "StudioOS Pro";
  for (const sh of sheets) {
    const ws = wb.addWorksheet(sh.name.slice(0, 31));
    const cols = sh.rows.length ? Object.keys(sh.rows[0]) : ["(trống)"];
    ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(60, Math.max(12, c.length + 4)) }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const r of sh.rows) ws.addRow(r);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function xlsxResponse(buf: Buffer, name: string) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
