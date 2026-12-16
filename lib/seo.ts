// Điểm SEO NỘI BỘ (heuristic) — không phải điểm chính thức của YouTube.
export function seoScore(title: string, keyword: string, description = "", tags = "") {
  const notes: string[] = [];
  let score = 0;
  const len = [...title].length;
  if (len >= 30 && len <= 70) { score += 25; notes.push(`Độ dài tiêu đề ${len} ký tự (tốt: 30–70)`); }
  else if (len > 0 && len <= 100) { score += 10; notes.push(`Tiêu đề ${len} ký tự — ${len < 30 ? "hơi ngắn" : "dài, có thể bị cắt trên mobile (>70)"}`); }
  else notes.push(len > 100 ? "Tiêu đề vượt 100 ký tự (giới hạn YouTube)" : "Chưa có tiêu đề");
  const kw = keyword.trim().toLowerCase();
  if (kw) {
    const t = title.toLowerCase();
    if (t.includes(kw)) { score += 25; notes.push("Tiêu đề chứa từ khóa chính"); if (t.indexOf(kw) < 40) { score += 10; notes.push("Từ khóa nằm ở nửa đầu tiêu đề"); } }
    else notes.push("Tiêu đề chưa chứa từ khóa chính");
    if (description.toLowerCase().slice(0, 200).includes(kw)) { score += 15; notes.push("Từ khóa xuất hiện trong 200 ký tự đầu description"); }
    else if (description) notes.push("Nên đưa từ khóa vào 2 dòng đầu description");
  } else notes.push("Chưa nhập từ khóa chính");
  if (description.length >= 200) { score += 10; notes.push("Description đủ dài (≥ 200 ký tự)"); }
  if (/\d{1,2}:\d{2}/.test(description)) { score += 5; notes.push("Có chapters/timestamps"); }
  const tagLen = tags.length;
  if (tagLen > 0 && tagLen <= 500) { score += 10; notes.push(`Tags ${tagLen}/500 ký tự`); } else if (tagLen > 500) notes.push("Tags vượt 500 ký tự");
  if (/[A-Z]{6,}/.test(title.replace(/[^A-Za-z]/g, (c) => c))) notes.push("Nhiều chữ IN HOA liên tiếp — cân nhắc tiết chế");
  return { score: Math.min(100, score), notes, length: len };
}
