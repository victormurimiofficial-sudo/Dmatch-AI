import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const auth = await import("../server/auth");
    if (!auth.sessionConfigured()) {
      return res.status(503).json({ error: "Account sessions are not configured. DMATCH_SESSION_SECRET must be set to a value of at least 32 characters in the production server environment." });
    }
    const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body ?? {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    if (username.length < 3 || username.length > 128) return res.status(400).json({ error: "Invalid account name." });
    const session = auth.issueSession(username, false);
    const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
    auth.setSessionCookie(res, session.token, session.maxAge, secure);
    return res.status(200).json({ authenticated: true, accessGranted: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error";
    console.error("DMATCH device-session module/runtime failure:", message, error instanceof Error ? error.stack : "");
    return res.status(503).json({ error: "Device session could not load its authentication module.", diagnostic: message });
  }
}
