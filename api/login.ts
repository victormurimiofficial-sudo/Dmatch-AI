import { timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { credentialsConfigured, issueSession, noStore, setSessionCookie } from "../server/auth";

const attempts = new Map<string, { count: number; resetAt: number }>();
export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!credentialsConfigured()) return res.status(503).json({ error: "Workspace authentication is not configured yet. Add the required Vercel environment variables." });
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  if (attempts.size > 500) for (const [key, value] of attempts) if (value.resetAt <= now) attempts.delete(key);
  const attempt = attempts.get(ip);
  if (attempt && attempt.resetAt > now && attempt.count >= 8) return res.status(429).json({ error: "Too many sign-in attempts. Wait 15 minutes and try again." });
  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body ?? {};
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (username.length > 128 || password.length > 512) return res.status(400).json({ error: "Invalid credential format." });
  const expectedUser = process.env.DMATCH_USERNAME ?? "";
  const expectedPassword = process.env.DMATCH_PASSWORD ?? "";
  const userA = Buffer.from(username);
  const userB = Buffer.from(expectedUser);
  const passA = Buffer.from(password);
  const passB = Buffer.from(expectedPassword);
  const validUser = userA.length === userB.length && timingSafeEqual(userA, userB);
  const validPassword = passA.length === passB.length && timingSafeEqual(passA, passB);
  if (!validUser || !validPassword) {
    const next = !attempt || attempt.resetAt <= now ? { count: 1, resetAt: now + 15 * 60 * 1000 } : { ...attempt, count: attempt.count + 1 };
    attempts.set(ip, next);
    return res.status(401).json({ error: "The username or password is incorrect." });
  }
  attempts.delete(ip);
  const session = issueSession(expectedUser);
  const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  setSessionCookie(res, session.token, session.maxAge, secure);
  return res.status(200).json({ authenticated: true, username: expectedUser });
}
