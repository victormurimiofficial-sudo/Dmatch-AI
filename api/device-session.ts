import type { VercelRequest, VercelResponse } from "@vercel/node";
import { issueSession, noStore, sessionConfigured, setSessionCookie } from "../server/auth";

export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!sessionConfigured()) return res.status(503).json({ error: "Workspace session service is not configured." });
  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body ?? {};
  const username = typeof body.username === "string" ? body.username.trim() : "";
  if (username.length < 3 || username.length > 128) return res.status(400).json({ error: "Invalid account name." });
  const session = issueSession(username, false);
  const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  setSessionCookie(res, session.token, session.maxAge, secure);
  return res.status(200).json({ authenticated: true, accessGranted: false });
}
