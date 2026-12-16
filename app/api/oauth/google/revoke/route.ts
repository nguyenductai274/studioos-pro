import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handler, requireApi, assertChannelAccess, clientIp } from "@/lib/auth";
import { revokeCredential } from "@/lib/youtube";
import { audit } from "@/lib/audit";

// Thu hồi kết nối: gọi endpoint revoke của Google và xóa token đã mã hóa.
export const POST = handler(async (req: NextRequest) => {
  const ctx = await requireApi("oauth.manage");
  const { channelId } = z.object({ channelId: z.string() }).parse(await req.json());
  await assertChannelAccess(ctx, channelId);
  await revokeCredential(channelId);
  await audit(ctx, "oauth.revoke", "Channel", channelId, undefined, await clientIp());
  return NextResponse.json({ message: "Đã thu hồi kết nối và xóa token" });
});
