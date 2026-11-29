import { createHmac, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const SESSION_TTL_SECONDS = 8 * 60 * 60;
const cookieName = "dmatch_session";

function secret() {
  const value = process.env.DMATCH_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("DMATCH_SESSION_SECRET must contain at least 32 characters.");
  return value;
}
function signature(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export function sessionConfigured() {
  const sessionSecret = process.env.DMATCH_SESSION_SECRET;
  return Boolean(sessionSecret && sessionSecret.length >= 32);
}
export function accessKeyConfigured() {
  return /^[a-f0-9]{64}$/i.test(process.env.DMATCH_ACCESS_KEY_HASH ?? "");
}
export function verifyWorkspaceAccess(candidate: string) {
  const configuredHash = process.env.DMATCH_ACCESS_KEY_HASH ?? "";
  if (!/^[a-f0-9]{64}$/i.test(configuredHash)) return false;
  const supplied = createHmac("sha256", secret()).update(candidate).digest();
  const expected = Buffer.from(configuredHash, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
export function credentialsConfigured() {
  const sessionSecret = process.env.DMATCH_SESSION_SECRET;
  return Boolean(process.env.DMATCH_USERNAME && process.env.DMATCH_PASSWORD && sessionSecret && sessionSecret.length >= 32);
}
export function issueSession(username: string, accessGranted = false) {
  const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ username, expires, accessGranted })).toString("base64url");
  return { token: `${payload}.${signature(payload)}`, maxAge: SESSION_TTL_SECONDS };
}
export function readSession(req: VercelRequest) {
  const cookieHeader = req.headers.cookie ?? "";
  const token = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token) return null;
  const [payload, supplied] = token.split(".");
  if (!payload || !supplied) return null;
  const expected = signature(payload);
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { username?: string; expires?: number; accessGranted?: boolean };
    if (typeof data.username !== "string" || !data.username || !data.expires || data.expires <= Math.floor(Date.now() / 1000)) return null;
    return { username: data.username, expires: data.expires, accessGranted: Boolean(data.accessGranted) };
  } catch { return null; }
}
export function setSessionCookie(res: VercelResponse, token: string, maxAge: number, secure: boolean) {
  res.setHeader("Set-Cookie", `${cookieName}=${token}; HttpOnly${secure ? "; Secure" : ""}; SameSite=Strict; Path=/; Max-Age=${maxAge}`);
}
export function clearSessionCookie(res: VercelResponse, secure: boolean) {
  res.setHeader("Set-Cookie", `${cookieName}=; HttpOnly${secure ? "; Secure" : ""}; SameSite=Strict; Path=/; Max-Age=0`);
}
export function noStore(res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
}
