import { createHmac, timingSafeEqual } from "crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  const secret = process.env.DMATCH_SESSION_SECRET ?? "";
  if (secret.length < 32) return res.status(503).json({ authenticated: false, configured: false, error: "Session service is not configured." });
  const cookie = req.headers.cookie ?? "";
  const token = cookie.split(";").map(x => x.trim()).find(x => x.startsWith("dmatch_session="))?.slice("dmatch_session=".length);
  if (!token) return res.status(200).json({ authenticated: false, configured: true });
  const [payload, supplied] = token.split(".");
  if (!payload || !supplied) return res.status(200).json({ authenticated: false, configured: true });
  const expected = createHmac("sha256", secret).update(payload).digest();
  const actual = Buffer.from(supplied, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return res.status(200).json({ authenticated: false, configured: true });
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.username !== "string" || !data.username || !Number.isFinite(data.expires) || data.expires <= Math.floor(Date.now()/1000)) return res.status(200).json({ authenticated: false, configured: true });
    return res.status(200).json({ authenticated: true, accessGranted: Boolean(data.accessGranted), username: data.username, expires: data.expires });
  } catch { return res.status(200).json({ authenticated: false, configured: true }); }
}
