import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clearSessionCookie, noStore } from "../server/auth";
export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const secure = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  clearSessionCookie(res, secure);
  return res.status(200).json({ authenticated: false });
}
