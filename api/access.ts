import type { VercelRequest, VercelResponse } from "@vercel/node";
import { accessKeyConfigured, issueSession, noStore, readSession, sessionConfigured, setSessionCookie, verifyWorkspaceAccess } from "../server/auth";

const attempts = new Map<string, { count: number; resetAt: number }>();

export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!sessionConfigured()) return res.status(503).json({ error: "Workspace session service is not configured." });
  if (!accessKeyConfigured()) return res.status(503).json({ error: "Workspace access has not been configured." });
  const account = readSession(req);
  if (!account) return res.status(401).json({ error: "Sign in to your account before entering the workspace key." });
  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body ?? {};
  const code = typeof body.code === "string" ? body.code : "";
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  if (attempts.size > 500) for (const [key, value] of attempts) if (value.resetAt <= now) attempts.delete(key);
  const attempt = attempts.get(ip);
  if (attempt && attempt.resetAt > now && attempt.count >= 5) return res.status(429).json({ error: "Too many key attempts. Wait 15 minutes and try again." });
  if (!/^\d{4}$/.test(code) || !verifyWorkspaceAccess(code)) {
    attempts.set(ip, !attempt || attempt.resetAt <= now ? { count: 1, resetAt: now + 15 * 60 * 1000 } : { ...attempt, count: attempt.count + 1 });
    return res.status(401).json({ error: "That access key is not valid." });
  }
  attempts.delete(ip);
  const session = issueSession(account.username, true);
  const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  setSessionCookie(res, session.token, session.maxAge, secure);
  return res.status(200).json({ authenticated: true, accessGranted: true });
}
