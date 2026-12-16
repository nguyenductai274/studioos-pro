import { NextResponse, type NextRequest } from "next/server";
import { getCtx, channelWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.redirect(new URL("/login", req.url));
  const { id } = await params;
  const ch = await prisma.channel.findFirst({ where: channelWhere(ctx, { id }) });
  if (!ch) return NextResponse.json({ error: "Không tìm thấy" }, { status: 404 });
  const to = req.nextUrl.searchParams.get("to");
  const url = to === "studio" ? `https://studio.youtube.com/channel/${ch.youtubeChannelId}` : `https://www.youtube.com/channel/${ch.youtubeChannelId}`;
  return NextResponse.redirect(url);
}
