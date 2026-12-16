// Dùng được cả ở Edge (middleware) và Node.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "sos_session";
const enc = new TextEncoder();

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET chưa cấu hình (>= 32 ký tự)");
  return enc.encode(s);
}

export type SessionPayload = { uid: string; ws: string };

export async function signSession(p: SessionPayload, maxAgeSec = 60 * 60 * 24 * 7) {
  return new SignJWT(p).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${maxAgeSec}s`).sign(secret());
}

export async function verifySession(token?: string | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return { uid: String(payload.uid), ws: String(payload.ws) };
  } catch {
    return null;
  }
}

export async function signState(data: Record<string, string>) {
  return new SignJWT(data).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("15m").sign(secret());
}
export async function verifyState(token: string) {
  const { payload } = await jwtVerify(token, secret());
  return payload as Record<string, string>;
}
