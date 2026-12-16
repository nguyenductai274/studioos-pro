import type { Channel } from "@prisma/client";

type Masked = { stealth: boolean; stealthRevenue?: boolean };

/** Dữ liệu kênh an toàn để render: khi Stealth bật, các trường nhận diện bị thay thế ngay trên server. */
export function viewChannel<T extends Pick<Channel, "id" | "code" | "name" | "handle" | "avatarUrl" | "youtubeChannelId" | "color">>(ch: T, m: Masked) {
  // Link đi qua redirect nội bộ để Channel ID không xuất hiện trong DOM khi bật Stealth
  const studio = m.stealth ? `/go/${ch.id}?to=studio` : `https://studio.youtube.com/channel/${ch.youtubeChannelId}`;
  const link = m.stealth ? `/go/${ch.id}?to=channel` : `https://www.youtube.com/channel/${ch.youtubeChannelId}`;
  if (!m.stealth) return { ...ch, displayName: ch.name, link, studio, masked: false };
  return {
    ...ch,
    name: `Channel #${ch.code}`,
    displayName: `Channel #${ch.code}`,
    handle: ch.handle ? "@hidden_" + ch.code : null,
    avatarUrl: null,
    youtubeChannelId: "UC••••••••" + ch.code,
    brandName: null,
    link,
    studio,
    masked: true,
  };
}

export function maskVideoId(id: string | null | undefined, stealth: boolean) {
  if (!id) return id ?? null;
  return stealth ? "•••••••" + id.slice(-2) : id;
}

export function maskText(s: string | null | undefined, stealth: boolean, replacement = "•••") {
  if (!s) return s ?? null;
  return stealth ? replacement : s;
}

export function maskMoney(n: number | null | undefined, m: Masked): number | null | "hidden" {
  if (m.stealthRevenue) return "hidden";
  return n ?? null;
}
