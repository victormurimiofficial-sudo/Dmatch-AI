import type { VercelRequest, VercelResponse } from "@vercel/node";
import { issueSession, noStore, sessionConfigured, setSessionCookie, verifyWorkspaceAccess } from "../server/auth";

const attempts = new Map<string, { count: number; resetAt: number }>();

export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!sessionConfigured()) return res.status(503).json({ error: "Workspace session service is not configured." });
  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body ?? {};
  const code = typeof body.code === "string" ? body.code : "";
  if (!/^\d{4}$/.test(code) || !verifyWorkspaceAccess(code)) return res.status(401).json({ error: "That access key is not valid." });
  const session = issueSession("workspace-member", true);
  const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  setSessionCookie(res, session.token, session.maxAge, secure);
  return res.status(200).json({ authenticated: true, accessGranted: true });
}
