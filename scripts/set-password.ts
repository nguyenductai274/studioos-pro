// Đặt/đổi mật khẩu cho một tài khoản: npm run user:password -- email@domain
import "dotenv/config";
import bcrypt from "bcryptjs";
import { createInterface } from "readline/promises";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) throw new Error("Cách dùng: npm run user:password -- email@domain");
  const users = await prisma.user.findMany({ where: { email } });
  if (!users.length) throw new Error(`Không tìm thấy user ${email}`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const pw = process.env.NEW_PASSWORD ?? (await rl.question("Mật khẩu mới (≥10 ký tự): "));
  rl.close();
  if (pw.length < 10) throw new Error("Mật khẩu tối thiểu 10 ký tự");
  await prisma.user.updateMany({ where: { email }, data: { passwordHash: await bcrypt.hash(pw, 12), active: true } });
  console.log(`✓ Đã đặt mật khẩu cho ${email}`);
}
main().catch((e) => { console.error("✗", (e as Error).message); process.exit(1); }).finally(() => prisma.$disconnect());
