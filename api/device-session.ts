import { createHmac } from "crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const TTL = 8 * 60 * 60;
function makeSession(username: string, accessGranted = false) {
  const secret = process.env.DMATCH_SESSION_SECRET ?? "";
  if (secret.length < 32) throw new Error("DMATCH_SESSION_SECRET is missing or shorter than 32 characters.");
  const expires = Math.floor(Date.now() / 1000) + TTL;
  const payload = Buffer.from(JSON.stringify({ username, expires, accessGranted })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { token: payload + "." + signature, expires };
}
export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    if (username.length < 3 || username.length > 128) return res.status(400).json({ error: "Enter a valid email or username." });
    const session = makeSession(username, false);
    const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
    res.setHeader("Set-Cookie", `dmatch_session=${session.token}; HttpOnly${secure ? "; Secure" : ""}; SameSite=Lax; Path=/; Max-Age=${TTL}`);
    return res.status(200).json({ authenticated: true, accessGranted: false, expires: session.expires });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Session creation failed.";
    console.error("DMATCH session creation:", message);
    return res.status(503).json({ error: message });
  }
}
